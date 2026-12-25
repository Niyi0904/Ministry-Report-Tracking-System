import { importFields, type ImportField, type ImportRow } from "./importData.ts";
import type { SchemaField } from "./schemaChecks";

export interface WorkbookSheet {
  sheet: string;
  headers: string[];
  rows: ImportRow[];
  kind: "records" | "summary" | "empty" | "unavailable";
  issue?: string;
}
export interface WorkbookPreview {
  worksheets: WorkbookSheet[];
  schemaHistory?: SchemaField[];
}
export interface SelectedSheet {
  sheet: WorkbookSheet;
  mapping: ImportField[];
}

export function classifyWorksheet(name: string): "summary" | "records" {
  return /^(summary|summaries|totals?|dashboard|overview)(\b|$)/i.test(name.trim()) ? "summary" : "records";
}

// Give each source row a unique ID for assignment and retry, retaining its Excel location.
export function combineWorksheets(selected: SelectedSheet[], excluded: Set<number> = new Set()) {
  const standard = importFields.filter(f => f !== "extra" && f !== "ignore");
  const headers: string[] = [...standard.map(f => ({ name: "Name", date: "Date", phone: "Phone", address: "Address", gender: "Gender", status: "Status", notes: "Notes", worker: "Worker" })[f])];
  const mapping: ImportField[] = [...standard];
  const extras = new Map<string, number>();
  const rows: ImportRow[] = [];
  let id = 0;
  for (const { sheet, mapping: fields } of selected) {
    const positions = new Map<number, number>();
    const occurrences = new Map<string, number>();
    fields.forEach((field, index) => {
      if (field === "ignore") return;
      if (field !== "extra") {
        const target = standard.indexOf(field);
        if (target >= 0) positions.set(index, target);
        return;
      }
      const label = sheet.headers[index];
      const key = label.trim().toLowerCase().replace(/\s+/g, " ");
      const occurrence = occurrences.get(key) || 0;
      occurrences.set(key, occurrence + 1);
      const extraKey = JSON.stringify([key, occurrence]);
      let target = extras.get(extraKey);
      if (target === undefined) {
        target = headers.length;
        extras.set(extraKey, target);
        headers.push(label); mapping.push("extra");
      }
      positions.set(index, target);
    });
    for (const source of sheet.rows) {
      const row = ++id;
      if (excluded.has(row)) continue;
      const values: string[] = Array(headers.length).fill("");
      for (const [from, to] of positions) values[to] = source.values[from] || "";
      rows.push({ row, values, sourceSheet: sheet.sheet, sourceRow: source.row });
    }
  }
  // Store the worksheet with each record as an additional field for reporting and export.
  const sourceIndex = headers.length;
  headers.push("Worksheet"); mapping.push("extra");
  for (const row of rows) {
    while (row.values.length < sourceIndex) row.values.push("");
    row.values.push(row.sourceSheet || "");
  }
  return { headers, mapping, rows };
}

export function possibleDuplicateRows(records: { row: number; name: string; phone: string | null }[]) {
  const groups = new Map<string, typeof records>();
  for (const record of records) {
    const key = record.name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
    if (!key) continue;
    groups.set(key, [...(groups.get(key) || []), record]);
  }
  const duplicates = new Set<number>();
  const phone = (value: string | null) => (value || "").replace(/\D/g, "");
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
      const a = phone(group[i].phone), b = phone(group[j].phone);
      if (!a || !b || a === b) { duplicates.add(group[i].row); duplicates.add(group[j].row); }
    }
  }
  return duplicates;
}
