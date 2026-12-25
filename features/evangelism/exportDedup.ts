export interface ExportIdentity {
  id: string;
  name: string;
  date?: Date | string | null;
  imported?: boolean;
}

function dateKey(value: ExportIdentity["date"]): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

/**
 * Deduplicate only the report rows, leaving the underlying activity intact.
 * Prefer the latest date, then a member-entered record over an import on the same day.
 */
export function deduplicateEvangelismExport<T>(rows: T[], identify: (row: T) => ExportIdentity) {
  const winners = new Map<string, { index: number; identity: ExportIdentity; day: string }>();
  rows.forEach((row, index) => {
    const identity = identify(row);
    const name = (identity.name || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
    // Unnamed rows cannot safely be matched to one another.
    const key = name ? `name:${name}` : `row:${index}`;
    const day = dateKey(identity.date);
    const prior = winners.get(key);
    const preferred = !prior || day > prior.day ||
      (day === prior.day && (
        (!!prior.identity.imported && !identity.imported) ||
        (!!prior.identity.imported === !!identity.imported && identity.id < prior.identity.id)
      ));
    if (preferred) winners.set(key, { index, identity, day });
  });
  const indices = new Set([...winners.values()].map(winner => winner.index));
  return { rows: rows.filter((_, index) => indices.has(index)), removed: rows.length - indices.size };
}