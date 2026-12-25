import type { SchemaField } from "./schemaChecks";

export const importFields = ["name", "date", "phone", "address", "gender", "status", "notes", "worker", "extra", "ignore"] as const;
export type ImportField = typeof importFields[number];
export interface ImportRow { row: number; values: string[]; sourceSheet?: string; sourceRow?: number }
export interface ImportSheet { sheets: string[]; sheet: string; headers: string[]; rows: ImportRow[]; schemaHistory?: SchemaField[] }
export interface ExtraField { label: string; value: string }
export interface ImportedSoul {
  row: number;
  name: string;
  workerName: string | null;
  date: string;
  phone: string | null;
  address: string | null;
  gender: "male" | "female" | null;
  status: "saved" | "filled" | "saved and filled" | null;
  notes: string | null;
  extraFields: ExtraField[];
}

const aliases: Record<string, ImportField> = {
  name: "name", names: "name", fullname: "name", soulname: "name", nameofperson: "name",
  date: "date", evangelismdate: "date", datereached: "date", reachedon: "date",
  phone: "phone", phonenumber: "phone", telephone: "phone", telephonenumber: "phone", contact: "phone",
  sn: "ignore", serialnumber: "ignore",
  address: "address", gender: "gender", sex: "gender", status: "status",
  notes: "notes", note: "notes", comments: "notes",
  nameofworkerintraining: "worker", workerintraining: "worker", reachedby: "worker",
};

export function normalizeWorkerName(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function matchWorkerAccount(name: string, members: { id: string; name: string }[]) {
  const matches = members.filter(member => normalizeWorkerName(member.name) === normalizeWorkerName(name));
  return matches.length === 1 ? matches[0].id : "";
}

export function resolveImportOwner(
  record: { row: number; workerName: string | null },
  options: {
    fixedContributorId?: string;
    contributorId: string | null;
    hasWorkerColumn: boolean;
    workerAccounts: Map<string, string | null>;
    rowAccounts: Map<number, string | null>;
  }
) {
  if (options.fixedContributorId) return options.fixedContributorId;
  if (options.rowAccounts.has(record.row)) return options.rowAccounts.get(record.row) ?? null;
  if (options.hasWorkerColumn && record.workerName) {
    return options.workerAccounts.get(normalizeWorkerName(record.workerName)) ?? null;
  }
  return options.contributorId;
}

export function suggestMapping(headers: string[]): ImportField[] {
  const used = new Set<ImportField>();
  return headers.map(header => {
    const key = header.toLowerCase().replace(/[^a-z0-9]/g, "");
    const field = Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : undefined;
    if (!field || used.has(field)) return "extra";
    used.add(field);
    return field;
  });
}

function parseDate(value: string): string | null {
  // Accept unambiguous ISO dates and Excel date cells converted to ISO by the reader.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value.trim());
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(date + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

export function prepareImport(headers: string[], rows: ImportRow[], mapping: ImportField[], defaultDate: string) {
  const errors: string[] = [];
  const records: ImportedSoul[] = [];
  if (mapping.length !== headers.length || mapping.some(f => !importFields.includes(f))) {
    return { records, errors: ["Invalid column mapping."] };
  }
  const core = importFields.filter(f => f !== "extra" && f !== "ignore");
  if (core.some(f => mapping.filter(m => m === f).length > 1)) {
    return { records, errors: ["Map each standard field only once."] };
  }
  if (!mapping.includes("name")) return { records, errors: ["Map a column to Name."] };
  if (!mapping.includes("date") && !parseDate(defaultDate)) return { records, errors: ["Choose a default date or map a date column."] };

  for (const row of rows) {
    const fields: Partial<Record<ImportField, string>> = {};
    const extraFields: ExtraField[] = [];
    mapping.forEach((field, i) => {
      const value = (row.values[i] || "").trim();
      if (field === "extra" && value) extraFields.push({ label: headers[i], value });
      else if (field !== "ignore") fields[field] = value;
    });
    const name = fields.name || "";
    const date = parseDate(fields.date || defaultDate);
    const gender = (fields.gender || "").toLowerCase();
    const status = (fields.status || "").toLowerCase().replace(/\s*&\s*/g, " and ").replace(/\s+/g, " ");
    const issues: string[] = [];
    if (!name) issues.push("name is required");
    if (!date) issues.push("use a valid YYYY-MM-DD date or Excel date");
    if (gender && gender !== "male" && gender !== "female") issues.push("gender must be male or female");
    if (status && !["saved", "filled", "saved and filled"].includes(status)) issues.push("status must be saved, filled, or saved and filled");
    if (issues.length) { errors.push(`Row ${row.row}: ${issues.join("; ")}`); continue; }
    records.push({
      row: row.row, name, workerName: fields.worker || null, date: date!, gender: gender ? gender as ImportedSoul["gender"] : null,
      status: status ? status as ImportedSoul["status"] : null,
      phone: fields.phone || null, address: fields.address || null, notes: fields.notes || null, extraFields,
    });
  }
  return { records, errors };
}
