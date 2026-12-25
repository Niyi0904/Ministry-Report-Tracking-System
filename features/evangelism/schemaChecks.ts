import type { ImportField, ImportRow } from "./importData";

export type ValueKind = "date" | "number" | "boolean" | "text";
export interface SchemaField { key: string; label: string; kinds: ValueKind[] }
export interface ColumnCheck {
  index: number;
  label: string;
  kinds: ValueKind[];
  blanks: number;
  warnings: string[];
}
export function columnKey(label: string) {
  return label.normalize("NFKC").toLowerCase().replace(new RegExp("[^\\p{L}\\p{N}]+", "gu"), "");
}
function valueKind(value: string): ValueKind {
  if (/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return "date";
  if (/^(true|false)$/i.test(value)) return "boolean";
  if (/^[+-]?\d+(?:\.\d+)?$/.test(value)) return "number";
  return "text";
}
export function profileColumns(headers: string[], rows: ImportRow[], mapping: ImportField[], history: SchemaField[] = []): ColumnCheck[] {
  const past = new Map(history.map(f => [f.key, f]));
  const keys = headers.map(columnKey);
  return headers.map((label, index) => {
    const key = keys[index];
    const values = rows.map(r => (r.values[index] || "").trim());
    const kinds = [...new Set(values.filter(Boolean).map(valueKind))];
    const blanks = values.filter(v => !v).length;
    const warnings: string[] = [];
    if (keys.filter(k => k === key).length > 1) warnings.push("Duplicate column heading. Check the mapping.");
    if (mapping[index] === "extra") warnings.push("Unrecognized or additional field. It will be stored as an additional field unless remapped.");
    if (history.length && !past.has(key)) warnings.push("New heading compared with previous imports in this workspace scope.");
    if (kinds.length > 1) warnings.push(`Mixed value formats: ${kinds.join(", ")}.`);
    const previous = past.get(key);
    if (previous && kinds.some(k => !previous.kinds.includes(k))) warnings.push(`Format differs from previous imports (${previous.kinds.join(", ") || "empty"}).`);
    if (blanks && blanks < values.length) warnings.push(`${blanks} of ${values.length} rows are blank.`);
    if (blanks === values.length) warnings.push("Column is empty.");
    if (mapping[index] === "phone" && kinds.includes("number")) warnings.push("Numeric phone values may have lost leading zeroes. Check the source.");
    if ((mapping[index] === "name" || mapping[index] === "worker") && kinds.includes("number")) {
      warnings.push("Some names contain only numbers. Check the column mapping.");
    }
    if (mapping[index] === "name") {
      const seen = new Set<string>();
      let repeats = 0;
      for (const value of values.filter(Boolean)) {
        const normalized = value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
        if (seen.has(normalized)) repeats++;
        seen.add(normalized);
      }
      if (repeats) warnings.push(`${repeats} repeated name(s) in this sheet. Review for possible duplicates.`);
    }
    return { index, label, kinds, blanks, warnings };
  });
}
export function mergeSchema(previous: SchemaField[], checks: ColumnCheck[]): SchemaField[] {
  const fields = new Map(previous.map(f => [f.key, f]));
  for (const check of checks) {
    const key = columnKey(check.label);
    if (!key) continue;
    const old = fields.get(key);
    fields.set(key, { key, label: old?.label || check.label, kinds: [...new Set([...(old?.kinds || []), ...check.kinds])] });
  }
  return [...fields.values()].slice(0, 500);
}