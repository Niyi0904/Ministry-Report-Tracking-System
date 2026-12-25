import { validDateKey } from "../ministryYear/types.ts";

export interface SoulEditValues {
  name: string;
  phone: string;
  address: string;
  gender: string;
  status: string;
  notes: string;
  date: string;
  extraFields: { label: string; value: string }[];
}

export function validateSoulEdit(input: unknown): SoulEditValues | null {
  if (!input || typeof input !== "object") return null;
  const data = input as Record<string, unknown>;
  const strings = ["name", "phone", "address", "gender", "status", "notes", "date"] as const;
  if (strings.some(key => typeof data[key] !== "string")) return null;
  const values = Object.fromEntries(strings.map(key => [key, (data[key] as string).trim()])) as Omit<SoulEditValues, "extraFields">;
  if (!values.name || values.name.length > 200 || values.phone.length > 100 || values.address.length > 2000 ||
    values.notes.length > 2000 || !validDateKey(values.date) ||
    !["", "male", "female"].includes(values.gender) || !["", "saved", "filled", "saved and filled"].includes(values.status) ||
    !Array.isArray(data.extraFields) || data.extraFields.length > 50) return null;
  const extras: SoulEditValues["extraFields"] = [];
  for (const field of data.extraFields) {
    if (!field || typeof field.label !== "string" || !field.label.trim() || field.label.length > 120 ||
      typeof field.value !== "string" || field.value.length > 2000) return null;
    extras.push({ label: field.label.trim(), value: field.value.trim() });
  }
  return { ...values, extraFields: extras };
}

// Older manual entries used different IDs for the global and session copies.
export function matchesLegacySoul(global: Record<string, unknown>, nested: Record<string, unknown>) {
  return ["name", "phone", "address", "gender", "status", "notes"].every(key =>
    (global[key] ?? "") === (nested[key] ?? ""));
}
