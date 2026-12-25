export interface MinistryYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  includeLegacy: boolean;
}
export interface MinistryYearSettings { years: MinistryYear[]; activeYearId: string | null }

export function ministryDateKey(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] || "";
  const date = value instanceof Date ? value :
    typeof value === "object" && "toDate" in value && typeof value.toDate === "function" ? value.toDate() : null;
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "";
}
export function validDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function dateInYear(date: string, year: MinistryYear) {
  return !!date && date >= year.startDate && date <= year.endDate;
}
export function yearForDate(date: string, years: MinistryYear[]) {
  return years.find(year => dateInYear(date, year)) || null;
}
export function belongsToYear(yearId: string | null | undefined, date: unknown, selected: MinistryYear | null, years: MinistryYear[]) {
  if (yearId) return !!selected && yearId === selected.id;
  const key = ministryDateKey(date);
  const legacyYear = years.find(year => year.includeLegacy && dateInYear(key, year));
  return selected ? legacyYear?.id === selected.id : !legacyYear;
}
export function yearsOverlap(start: string, end: string, year: MinistryYear) {
  return start <= year.endDate && end >= year.startDate;
}
export function defaultYearDate(year: MinistryYear | null) {
  const today = new Date().toISOString().slice(0, 10);
  const key = year && !dateInYear(today, year) ? year.startDate : today;
  return new Date(key + "T12:00:00.000Z");
}

export function defaultYearMonth(year: MinistryYear | null) {
  const today = new Date().toISOString().slice(0, 10);
  return (year && !dateInYear(today, year) ? year.startDate : today).slice(0, 7);
}