import { columnKey } from "./schemaChecks";
import type { ExtraField } from "./importData";

export interface EvangelismExportRecord {
  name: string;
  date?: Date | string | null;
  phone?: string | null;
  address?: string | null;
  gender?: string | null;
  status?: string | null;
  notes?: string | null;
  workerName?: string | null;
  extraFields?: ExtraField[];
}
export interface ExportColumn { key: string; header: string }

const standard: ExportColumn[] = [
  { key: "name", header: "Name" }, { key: "date", header: "Date" },
  { key: "status", header: "Status" }, { key: "gender", header: "Gender" },
  { key: "phone", header: "Phone" }, { key: "address", header: "Address" },
  { key: "notes", header: "Notes" }, { key: "workerName", header: "Worker name" },
];

export function buildEvangelismExport(records: EvangelismExportRecord[]) {
  const extraColumns = new Map<string, ExportColumn>();
  const rows = records.map(record => {
    const date = record.date ? new Date(record.date) : null;
    const row: Record<string, string> = {
      name: record.name || "", date: date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "",
      status: record.status || "", gender: record.gender || "", phone: record.phone || "",
      address: record.address || "", notes: record.notes || "", workerName: record.workerName || "",
    };
    const occurrences = new Map<string, number>();
    for (const field of record.extraFields || []) {
      if (!field || typeof field.label !== "string" || typeof field.value !== "string") continue;
      const labelKey = columnKey(field.label) || field.label;
      const occurrence = (occurrences.get(labelKey) || 0) + 1;
      occurrences.set(labelKey, occurrence);
      const key = "extra:" + JSON.stringify([labelKey, occurrence]);
      if (!extraColumns.has(key)) {
        extraColumns.set(key, { key, header: `Additional: ${field.label}${occurrence > 1 ? ` (${occurrence})` : ""}` });
      }
      row[key] = field.value;
    }
    return row;
  });
  const columns = [...standard, ...extraColumns.values()];
  return { rows, columns, headers: columns.map(c => c.header) };
}