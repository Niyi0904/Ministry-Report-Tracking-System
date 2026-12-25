"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { importFields, matchWorkerAccount, normalizeWorkerName, prepareImport, resolveImportOwner, suggestMapping, type ImportField, type ImportSheet } from "@/features/evangelism/importData";
import { toast } from "sonner";
import { useMinistryYear } from "@/features/ministryYear/context";
import { yearForDate } from "@/features/ministryYear/types";
import { profileColumns } from "@/features/evangelism/schemaChecks";

const fieldLabels: Record<ImportField, string> = {
  name: "Name", date: "Evangelism date", phone: "Phone", address: "Address", gender: "Gender",
  status: "Status", notes: "Notes", worker: "Worker name", extra: "Additional field", ignore: "Ignore column",
};
interface Member { id: string; name: string }
interface Submission {
  headers: string[];
  rows: ImportSheet["rows"];
  mapping: ImportField[];
  defaultDate: string;
  contributorId: string;
  workerAssignments?: { name: string; contributorId: string | null }[];
  rowAssignments?: { row: number; contributorId: string | null }[];
  confirmed: true;
  importId: string;
}
async function responseData(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The request failed.");
  return data;
}

export function EvangelismImport({ mode = "admin" }: { mode?: "admin" | "member" }) {
  const endpoint = mode === "admin" ? "/api/admin/evangelism/import" : "/api/evangelism/import";
  const client = useQueryClient();
  const { years } = useMinistryYear();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const [sheet, setSheet] = useState<ImportSheet | null>(null);
  const [mapping, setMapping] = useState<ImportField[]>([]);
  const [defaultDate, setDefaultDate] = useState("");
  const [contributor, setContributor] = useState("");
  const [workerOverrides, setWorkerOverrides] = useState<Record<string, string>>({});
  const [rowOverrides, setRowOverrides] = useState<Record<number, string>>({});
  const [previewPage, setPreviewPage] = useState(0);
  const [confirmation, setConfirmation] = useState<{ payload: Submission; destinations: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submission, setSubmission] = useState<Submission | null>(null);
  const members = useQuery({
    queryKey: ["admin-evangelism-import-members"],
    queryFn: async (): Promise<Member[]> => (await responseData(await fetch("/api/admin/evangelism/import", { cache: "no-store" }))).members,
    enabled: open && mode === "admin",
  });
  const prepared = useMemo(() => sheet
    ? prepareImport(sheet.headers, sheet.rows, mapping, defaultDate)
    : { records: [], errors: [] }, [sheet, mapping, defaultDate]);

  const columnChecks = useMemo(() => sheet ? profileColumns(sheet.headers, sheet.rows, mapping, sheet.schemaHistory || []) : [], [sheet, mapping]);
  const hasHistory = !!sheet?.schemaHistory?.length;
  const hasWorker = mode === "admin" && mapping.includes("worker");
  const workers = useMemo(() => {
    const names = new Map<string, string>();
    if (hasWorker) for (const record of prepared.records) {
      if (record.workerName) names.set(normalizeWorkerName(record.workerName), record.workerName);
    }
    return [...names.entries()].map(([key, name]) => ({
      key, name, contributorId: workerOverrides["worker:" + key] ?? matchWorkerAccount(name, members.data ?? []),
    }));
  }, [hasWorker, prepared.records, workerOverrides, members.data]);

  const workerAccounts = new Map(workers.map(w => [w.key, w.contributorId || null]));
  const rowAccounts = new Map(Object.entries(rowOverrides).map(([row, id]) => [Number(row), id || null]));
  const preview = prepared.records.map(record => {
    const owner = resolveImportOwner(record, {
      contributorId: contributor || null, hasWorkerColumn: hasWorker, workerAccounts, rowAccounts,
    });
    const member = members.data?.find(m => m.id === owner);
    const ministryYear = yearForDate(record.date, years);
    return { ...record, owner, ministryYear: ministryYear?.name || (years.length ? "Outside configured years" : "Legacy records"), destination: mode === "member" ? "Your signed-in account" :
      owner ? `${member?.name || "Member"} (${owner})` : "General ministry report" };
  });
  const outsideYear = years.length > 0 && preview.some(r => r.ministryYear === "Outside configured years");
  const previewPageCount = Math.max(1, Math.ceil(preview.length / 10));
  const currentPage = Math.min(previewPage, previewPageCount - 1);

  function review() {
    if (!sheet || outsideYear || prepared.errors.length || !preview.length || (mode === "admin" && !members.isSuccess)) return;
    const payload: Submission = {
      headers: sheet.headers, rows: sheet.rows, mapping, defaultDate, contributorId: contributor,
      workerAssignments: hasWorker ? workers.map(w => ({ name: w.name, contributorId: w.contributorId || null })) : [],
      rowAssignments: mode === "admin" ? preview.map(r => ({ row: r.row, contributorId: r.owner })) : [],
      confirmed: true, importId: crypto.randomUUID(),
    };
    setConfirmation({ payload, destinations: preview.map(r => r.destination) });
  }

  function reset(clearInput = true) {
    setFile(null); setSheet(null); setMapping([]); setDefaultDate(""); setContributor(""); setWorkerOverrides({});
    setRowOverrides({}); setPreviewPage(0); setConfirmation(null);
    setError(""); setSubmission(null); if (clearInput) setInputVersion(v => v + 1);
  }
  function onOpenChange(value: boolean) {
    if (busy) return;
    setOpen(value);
    if (!value) reset();
  }
  async function readFile(nextFile: File, sheetName?: string) {
    setBusy(true); setError(""); setSheet(null); setMapping([]); setRowOverrides({}); setPreviewPage(0);
    try {
      const form = new FormData();
      form.set("file", nextFile);
      if (sheetName) form.set("sheet", sheetName);
      const data: ImportSheet = await responseData(await fetch(endpoint, { method: "POST", body: form }));
      setSheet(data); setMapping(suggestMapping(data.headers));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read workbook.");
    } finally { setBusy(false); }
  }
  async function submit() {
    if (!confirmation) return;
    const payload = submission || confirmation.payload;
    setSubmission(payload); setBusy(true); setError("");
    try {
      const result = await responseData(await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      }));
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin-evangelism"] }),
        client.invalidateQueries({ queryKey: ["evangelism"] }),
      ]);
      toast.success(`Imported ${result.count} evangelism records.`);
      setOpen(false); reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed. Retry the same import.");
    } finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild><Button className="bg-[#634832] text-white hover:bg-[#4d3827]"><Upload size={16} /> Import Excel</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>Import evangelism records</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Upload an .xlsx workbook, map its columns, and review the records before importing. Up to 150 rows and 5 MB per import.</p>
      <div className="space-y-4">
        {!confirmation && <>
        <label className="block space-y-2 text-sm font-medium">
          <span className="flex items-center gap-2"><FileSpreadsheet size={16} /> Excel workbook</span>
          <Input key={inputVersion} type="file" accept=".xlsx" disabled={busy || !!submission} onChange={e => {
            const next = e.target.files?.[0];
            if (next) { reset(false); setFile(next); void readFile(next); }
          }} />
        </label>
        {file && <p className="break-all text-sm text-muted-foreground">Selected workbook · {file.name}</p>}
        {sheet && <>
          <label className="block space-y-2 text-sm font-medium"><span>Worksheet</span>
            <select className="w-full rounded-md border bg-background p-2" value={sheet.sheet} disabled={busy || !!submission}
              onChange={e => { if (file) void readFile(file, e.target.value); }}>
              {sheet.sheets.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            {mode === "admin" ? <label className="space-y-2 text-sm font-medium"><span>{hasWorker ? "Member for rows without a worker" : "Credit to member (optional)"}</span>
              <select className="w-full rounded-md border bg-background p-2" value={contributor} disabled={busy || !!submission || members.isLoading}
                onChange={e => setContributor(e.target.value)}>
                <option value="">General ministry report</option>
                {members.data?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              {members.isError && <span className="block text-red-700">Could not load members. <button type="button" className="underline" onClick={() => members.refetch()}>Retry</button></span>}
            </label> : <p className="self-center text-sm text-muted-foreground">Records will be credited to your account.</p>}
            <label className="space-y-2 text-sm font-medium"><span>Default date for blank dates</span>
              <Input type="date" value={defaultDate} disabled={busy || !!submission} onChange={e => setDefaultDate(e.target.value)} />
            </label>
          </div>
          <section className="space-y-2">
            <h3 className="font-semibold">Column mapping</h3>
            <p className="text-sm text-muted-foreground">Map one column to Name and a date column or default date. Unrecognized columns can be saved as additional fields.</p>
            <div className="space-y-2 rounded-xl border p-3">
              {sheet.headers.map((header, i) => <div key={i} className="grid grid-cols-2 items-center gap-3 text-sm">
                <span className="break-words">{i + 1}. {header}</span>
                <select aria-label={`Map column ${i + 1}: ${header}`} className="min-w-0 rounded-md border bg-background p-2"
                  value={mapping[i]} disabled={busy || !!submission}
                  onChange={e => { setMapping(old => old.map((v, j) => j === i ? e.target.value as ImportField : v)); setRowOverrides({}); setPreviewPage(0); }}>
                  {importFields.map(field => <option key={field} value={field}>{fieldLabels[field]}</option>)}
                </select>
              </div>)}
            </div>
          </section>
          <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
            <h3 className="font-semibold">Column checks</h3>
            <p className="text-sm text-muted-foreground">{hasHistory
              ? "Compared with headings and value formats from previous confirmed imports in this scope."
              : "No previous import baseline is available yet. Checking this file for unfamiliar headings, blanks and mixed formats."}</p>
            {columnChecks.some(c => c.warnings.length) ? columnChecks.filter(c => c.warnings.length).map(c => <div key={c.index} className="rounded-lg bg-background p-3 text-sm">
              <p className="font-semibold">{c.index + 1}. {c.label}</p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{c.warnings.map(w => <li key={w}>{w}</li>)}</ul>
            </div>) : <p className="text-sm text-emerald-700">No column warnings detected.</p>}
            <p className="text-xs text-muted-foreground">Warnings need review. Invalid required fields and values still block confirmation.</p>
          </section>
          {hasWorker && <section className="space-y-2">
            <h3 className="font-semibold">Match workers to accounts</h3>
            <p className="text-sm text-muted-foreground">Review each match. Unmatched workers stay in the general report with their original name.</p>
            {members.isLoading && <p className="text-sm">Loading members...</p>}
            {members.isError && <p className="text-sm text-red-700">Could not load members. <button type="button" className="underline" onClick={() => members.refetch()}>Retry</button></p>}
            {workers.map(worker => <label key={worker.key} className="grid grid-cols-2 items-center gap-3 text-sm">
              <span className="break-words">{worker.name}</span>
              <select className="min-w-0 rounded-md border bg-background p-2" value={worker.contributorId}
                disabled={busy || !!submission || !members.isSuccess}
                onChange={e => setWorkerOverrides(old => ({ ...old, ["worker:" + worker.key]: e.target.value }))}>
                <option value="">General report only</option>
                {members.data?.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
              </select>
            </label>)}
          </section>}
          <section className="space-y-2">
            <h3 className="font-semibold">Preview</h3>
            <p className="text-sm text-muted-foreground">{prepared.records.length} valid of {sheet.rows.length} rows. Missing optional fields are left empty.</p>
            {prepared.errors.length > 0 && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {prepared.errors.slice(0, 8).map((message, i) => <p key={i}>{message}</p>)}
              {prepared.errors.length > 8 && <p>And {prepared.errors.length - 8} more errors.</p>}
            </div>}
            {outsideYear && <p role="alert" className="text-sm text-red-700">Some dates fall outside all configured ministry years. Correct the dates or create the missing year before importing.</p>}
            <p className="text-sm text-muted-foreground">Review each record and its Firestore destination. Admins can change the account for any individual row.</p>
            {preview.slice(currentPage * 10, (currentPage + 1) * 10).map(r => <div key={r.row} className="space-y-2 rounded-lg border p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>Row {r.row} · {r.name}</strong><span className="text-muted-foreground">{r.date} · {r.status || "No status"}</span>
              </div>
              <p className="text-muted-foreground">Ministry year · {r.ministryYear}</p>
              {r.workerName && <p className="text-muted-foreground">Worker in file · {r.workerName}</p>}
              {mode === "admin" ? <label className="grid gap-1">
                <span className="font-medium">Save to account</span>
                <select className="w-full rounded-md border bg-background p-2" value={r.owner || ""} disabled={busy || !members.isSuccess}
                  onChange={e => setRowOverrides(old => ({ ...old, [r.row]: e.target.value }))}>
                  <option value="">General ministry report</option>
                  {members.data?.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
                </select>
              </label> : <p>{r.destination}</p>}
              <p className="break-all text-xs text-muted-foreground">Firestore · souls · {r.owner ? `userId: ${r.owner}` : mode === "member" ? "signed-in account" : "no member assigned"}</p>
              <details><summary className="cursor-pointer text-muted-foreground">Record fields</summary>
                <dl className="mt-2 space-y-1 break-words">
                  {[["Phone", r.phone], ["Address", r.address], ["Gender", r.gender], ["Notes", r.notes], ...r.extraFields.map(f => [f.label, f.value])].filter(([, value]) => !!value)
                    .map(([label, value], i) => <div key={i}><dt className="inline font-medium">{label} · </dt><dd className="inline">{value}</dd></div>)}
                </dl>
              </details>
            </div>)}
            {previewPageCount > 1 && <div className="flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPreviewPage(currentPage - 1)}>Previous</Button>
              <span className="text-sm">Page {currentPage + 1} of {previewPageCount}</span>
              <Button variant="outline" size="sm" disabled={currentPage + 1 >= previewPageCount} onClick={() => setPreviewPage(currentPage + 1)}>Next</Button>
            </div>}
          </section>
        </>}
        </>}
        {confirmation && <section className="space-y-3 rounded-xl border p-4">
          <h3 className="text-lg font-semibold">Confirm database import</h3>
          <p className="text-sm">These {confirmation.payload.rows.length} rows will be written to Firestore. Review the destinations before confirming.</p>
          {[...new Set(confirmation.destinations)].map(destination => <div key={destination} className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted/50 p-3 text-sm">
            <span className="break-all">{destination}</span><strong>{confirmation.destinations.filter(d => d === destination).length} records</strong>
          </div>)}
          <p className="text-xs text-muted-foreground">Records are saved in souls and linked to evangelism sessions. Assigned records appear in the selected account report.</p>
        </section>}
        {error && <p role="alert" className="whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {submission && error && <p className="text-sm text-muted-foreground">Retry uses the same import ID. Starting over could duplicate records if the previous request succeeded.</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {submission && error && <Button variant="outline" disabled={busy} onClick={() => reset()}>Start over</Button>}
          {confirmation && !submission && <Button variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>Back to preview</Button>}
          {confirmation ? <Button disabled={busy} className="bg-[#634832] text-white hover:bg-[#4d3827]" onClick={submit}>
            {busy ? "Importing..." : submission ? "Retry import" : "Confirm and import"}
          </Button> : <Button disabled={busy || !sheet || outsideYear || (mode === "admin" && !members.isSuccess) || !!prepared.errors.length || !prepared.records.length}
            className="bg-[#634832] text-white hover:bg-[#4d3827]" onClick={review}>Review and confirm</Button>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}