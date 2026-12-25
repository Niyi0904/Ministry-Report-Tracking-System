import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { MinistryYearError, resolveRecordYears } from "@/lib/firebase/ministryYears";
import { mergeSchema, profileColumns, type SchemaField } from "@/features/evangelism/schemaChecks";
import { importFields, normalizeWorkerName, prepareImport, resolveImportOwner, type ImportField, type ImportRow, type ImportSheet } from "@/features/evangelism/importData";
import { classifyWorksheet, type WorkbookSheet } from "@/features/evangelism/workbookImport";

const maxRows = 150;
const maxColumns = 50;

function failure(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function readSheet(req: Request, schemaKey: string) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx")) return failure("Choose an .xlsx workbook.");
  if (file.size > 5 * 1024 * 1024) return failure("Workbook must be 5 MB or smaller.");
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    return failure("This file could not be read as an .xlsx workbook.");
  }
  const sheets = workbook.worksheets.map(sheet => sheet.name);
  if (sheets.length > 50) return failure("Workbook exceeds 50 worksheets.");
  const requested = form.get("sheet");
  const sheet = requested ? workbook.getWorksheet(String(requested)) : workbook.worksheets[0];
  if (!sheet) return failure("No worksheet found.");

  function cellText(cell: import("exceljs").Cell): string {
    const value = cell.value;
    if (value == null) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === "object" && "formula" in value) {
      const result = value.result;
      if (result instanceof Date) return result.toISOString().slice(0, 10);
      return typeof result === "string" || typeof result === "number" || typeof result === "boolean" ? String(result).trim() : "";
    }
    return cell.text.trim();
  }

  function parseWorksheet(sheet: import("exceljs").Worksheet): WorkbookSheet {
  const kind = classifyWorksheet(sheet.name);
  const unavailable = (issue: string): WorkbookSheet => ({ sheet: sheet.name, headers: [], rows: [], kind: "unavailable", issue });
  if (kind === "summary") return { sheet: sheet.name, headers: [], rows: [], kind };
  if (sheet.rowCount > 5000) return unavailable("Worksheet exceeds 5,000 rows.");
  let headers: string[] | null = null;
  const rows: ImportRow[] = [];
  for (let n = 1; n <= sheet.rowCount; n++) {
    const row = sheet.getRow(n);
    if (row.cellCount > maxColumns) return unavailable("Worksheet exceeds 50 columns.");
    const values = Array.from({ length: row.cellCount }, (_, i) => cellText(row.getCell(i + 1)));
    if (!values.some(Boolean)) continue;
    if (!headers) {
      headers = values.map((v, i) => v || `Column ${i + 1}`);
      if (headers.some(h => h.length > 120)) return unavailable("Column headings must be at most 120 characters.");
      continue;
    }
    if (values.length > headers.length && values.slice(headers.length).some(Boolean)) {
      while (headers.length < values.length) headers.push(`Column ${headers.length + 1}`);
    }
    if (values.some(v => v.length > 2000)) return unavailable(`Row ${n} has a cell longer than 2,000 characters.`);
    rows.push({ row: n, values });
    if (rows.length > maxRows) return unavailable("Worksheet exceeds 150 data rows.");
  }
  return { sheet: sheet.name, headers: headers || [], rows, kind: rows.length ? "records" : "empty" };
  }
  const schema = await adminDb.collection("evangelismImportSchemas").doc(schemaKey).get();
  const schemaHistory = (schema.data()?.fields || []) as SchemaField[];
  if (form.get("allSheets") === "true") {
    return NextResponse.json({ worksheets: workbook.worksheets.map(parseWorksheet), schemaHistory }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const parsed = parseWorksheet(sheet);
  if (parsed.kind !== "records") return failure(parsed.issue || "The worksheet has no importable data rows.");
  const result: ImportSheet = { sheets, sheet: sheet.name, headers: parsed.headers, rows: parsed.rows, schemaHistory };
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export async function handleEvangelismImport(req: Request, actorUid: string, fixedContributorId?: string) {
  try {
    const schemaKey = hash(fixedContributorId ? "member:" + actorUid : "admin");
    if (req.headers.get("content-type")?.includes("multipart/form-data")) return await readSheet(req, schemaKey);

    const bodyText = await req.text();
    if (bodyText.length > 1_000_000) return failure("Import request is too large.");
    let body;
    try { body = JSON.parse(bodyText); } catch { return failure("Invalid import request."); }
    const { headers, rows, mapping, defaultDate, importId } = body ?? {};
    const contributorId: string | null = fixedContributorId ?? (body?.contributorId || null);
    const assignments: unknown = fixedContributorId ? [] : (body?.workerAssignments ?? []);
    const rowAssignments: unknown = fixedContributorId ? [] : (body?.rowAssignments ?? []);
    if (!Array.isArray(headers) || !headers.length || headers.length > maxColumns ||
      headers.some(h => typeof h !== "string" || !h || h.length > 120) ||
      !Array.isArray(mapping) || mapping.length !== headers.length || mapping.some(f => !importFields.includes(f as ImportField)) ||
      !Array.isArray(rows) || !rows.length || rows.length > maxRows ||
      rows.some(r => !r || !Number.isInteger(r.row) || r.row < 1 || !Array.isArray(r.values) ||
        r.values.length > headers.length || r.values.some((v: unknown) => typeof v !== "string" || v.length > 2000) ||
        (r.sourceSheet !== undefined && (typeof r.sourceSheet !== "string" || !r.sourceSheet || r.sourceSheet.length > 31)) ||
        (r.sourceRow !== undefined && (!Number.isInteger(r.sourceRow) || r.sourceRow < 1 || r.sourceRow > 5000))) ||
      new Set(rows.map(r => r.row)).size !== rows.length ||
      typeof defaultDate !== "string" || (contributorId !== null && (typeof contributorId !== "string" || contributorId.includes("/"))) ||
      typeof importId !== "string" || !/^[a-f0-9-]{36}$/i.test(importId) ||
      !Array.isArray(assignments) || assignments.length > maxRows ||
      assignments.some(a => !a || typeof a.name !== "string" || !a.name.trim() || a.name.length > 200 ||
        (a.contributorId !== null && (typeof a.contributorId !== "string" || !a.contributorId || a.contributorId.includes("/")))) ||
      new Set(assignments.map(a => normalizeWorkerName(a.name))).size !== assignments.length ||
      body?.confirmed !== true || !Array.isArray(rowAssignments) || rowAssignments.length > maxRows ||
      rowAssignments.some(a => !a || !Number.isInteger(a.row) || !rows.some(r => r.row === a.row) ||
        (a.contributorId !== null && (typeof a.contributorId !== "string" || !a.contributorId || a.contributorId.includes("/")))) ||
      new Set(rowAssignments.map(a => a.row)).size !== rowAssignments.length) return failure("Invalid or unconfirmed import data.");

    const prepared = prepareImport(headers, rows, mapping, defaultDate);
    if (prepared.errors.length) return failure(prepared.errors.slice(0, 10).join("\n"));
    if (prepared.records.some(r => r.name.length > 200 || (r.workerName?.length ?? 0) > 200)) return failure("Names must be at most 200 characters.");

    const workerAccounts = new Map<string, string | null>(assignments.map(a => [normalizeWorkerName(a.name), a.contributorId]));
    const hasWorkerColumn = mapping.includes("worker") && !fixedContributorId;
    const rowAccounts = new Map<number, string | null>(rowAssignments.map(a => [a.row, a.contributorId]));
    const attributed = prepared.records.map(record => ({
      ...record, owner: resolveImportOwner(record, { fixedContributorId, contributorId, hasWorkerColumn, workerAccounts, rowAccounts }),
    }));
    const memberIds = [...new Set(attributed.map(r => r.owner).filter((id): id is string => !!id))];
    const yearIds = await resolveRecordYears(attributed.map(r => r.date));
    const yearsByDate = new Map(attributed.map((r, i) => [r.date, yearIds[i]]));
    const importKey = hash(actorUid + ":" + importId);
    const digest = hash(JSON.stringify({ headers, rows, mapping, defaultDate, contributorId, assignments, rowAssignments }));
    const auditRef = adminDb.collection("evangelismImports").doc(importKey);
    const schemaRef = adminDb.collection("evangelismImportSchemas").doc(schemaKey);
    const result = await adminDb.runTransaction(async tx => {
      const audit = await tx.get(auditRef);
      if (audit.exists) {
        if (audit.data()?.digest !== digest) return { conflict: true as const };
        return { count: audit.data()?.count as number };
      }
      const schema = await tx.get(schemaRef);
      const members = await Promise.all(memberIds.map(id => tx.get(adminDb.collection("users").doc(id))));
      if (members.some(member => !member.exists)) return { missingMember: true as const };

      const now = new Date();
      const sources = new Map<number, ImportRow>(rows.map(r => [r.row, r]));
      const groups = new Map<string, typeof attributed>();
      for (const record of attributed) {
        const key = JSON.stringify([record.date, record.owner, record.workerName]);
        const group = groups.get(key) || [];
        group.push(record);
        groups.set(key, group);
      }
      for (const [key, records] of groups) {
        const { date, owner, workerName } = records[0];
        const sessionId = hash(importKey + ":session:" + key);
        const sessionRef = adminDb.collection("evangelism").doc(sessionId);
        const evangelismDate = new Date(date + "T00:00:00.000Z");
        const monthKey = date.slice(0, 7);
        const ministryYearId = yearsByDate.get(date) || null;
        tx.set(sessionRef, { userId: owner, ministryYearId, workerName, evangelismDate, monthKey, totalSouls: records.length, createdAt: now, importId: importKey, importedBy: actorUid });
        for (const record of records) {
          const soulId = hash(importKey + ":row:" + record.row);
          const soul = {
            ministryYearId, name: record.name, phone: record.phone, address: record.address, gender: record.gender,
            status: record.status, notes: record.notes, workerName: record.workerName, extraFields: record.extraFields, createdAt: now,
          };
          tx.set(sessionRef.collection("souls").doc(soulId), soul);
          tx.set(adminDb.collection("souls").doc(soulId), {
            ...soul, userId: owner, evangelismId: sessionId, evangelismDate, monthKey,
            importId: importKey, importedBy: actorUid, sourceRow: sources.get(record.row)?.sourceRow ?? record.row,
            sourceSheet: sources.get(record.row)?.sourceSheet ?? null,
          });
        }
      }
      const previous = (schema.data()?.fields || []) as SchemaField[];
      const fields = mergeSchema(previous, profileColumns(headers, rows, mapping, previous));
      tx.set(schemaRef, { fields, updatedAt: now });
      tx.set(auditRef, { digest, importedBy: actorUid, contributorId, count: prepared.records.length, createdAt: now });
      return { count: prepared.records.length };
    });
    if ("conflict" in result) return failure("This import was already submitted with different data. Start a new import.", 409);
    if ("missingMember" in result) return failure("A selected member no longer exists.");
    return NextResponse.json({ count: result.count });
  } catch (error) {
    if (error instanceof MinistryYearError) return failure(error.message);
    console.error("Evangelism import failed", error);
    return failure("Import failed. You can retry the same import safely.", 500);
  }
}
