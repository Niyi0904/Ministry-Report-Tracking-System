"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { importFields, matchWorkerAccount, normalizeWorkerName, prepareImport, resolveImportOwner, suggestMapping, type ImportField } from "@/features/evangelism/importData";
import { combineWorksheets, possibleDuplicateRows, type SelectedSheet, type WorkbookPreview } from "@/features/evangelism/workbookImport";
import { profileColumns } from "@/features/evangelism/schemaChecks";
import { useMinistryYear } from "@/features/ministryYear/context";
import { yearForDate } from "@/features/ministryYear/types";
import { toast } from "sonner";

const fieldLabels: Record<ImportField, string> = {
  name: "Name", date: "Evangelism date", phone: "Phone", address: "Address", gender: "Gender",
  status: "Status", notes: "Notes", worker: "Worker name", extra: "Additional field", ignore: "Ignore column",
};
interface Member { id: string; name: string }
interface Submission {
  headers: string[];
  rows: ReturnType<typeof combineWorksheets>["rows"];
  mapping: ImportField[];
  defaultDate: string;
  contributorId: string;
  rowAssignments: { row: number; contributorId: string | null }[];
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
  const [version, setVersion] = useState(0);
  const [book, setBook] = useState<WorkbookPreview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, ImportField[]>>({});
  const [active, setActive] = useState("");
  const [defaultDate, setDefaultDate] = useState("");
  const [contributor, setContributor] = useState("");
  const [workers, setWorkers] = useState<Record<string, string>>({});
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [excluded, setExcluded] = useState<number[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [page, setPage] = useState(0);
  const [confirm, setConfirm] = useState<Submission | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const members = useQuery({
    queryKey: ["admin-evangelism-import-members"],
    queryFn: async (): Promise<Member[]> => (await responseData(await fetch("/api/admin/evangelism/import", { cache: "no-store" }))).members,
    enabled: open && mode === "admin",
  });

  const selectedSheets: SelectedSheet[] = (book?.worksheets || [])
    .filter(sheet => selected.includes(sheet.sheet))
    .map(sheet => ({ sheet, mapping: mappings[sheet.sheet] || [] }));
  const current = book?.worksheets.find(sheet => sheet.sheet === active);
  const combined = combineWorksheets(selectedSheets);
  const included = combineWorksheets(selectedSheets, new Set(excluded));
  const prepared = prepareImport(included.headers, included.rows, included.mapping, defaultDate);
  const mappingErrors = selectedSheets.filter(({ mapping }) =>
    !mapping.includes("name") || importFields.some(f => f !== "extra" && f !== "ignore" && mapping.filter(m => m === f).length > 1)
  ).map(({ sheet }) => "Check the Name and standard field mappings in " + sheet.sheet + ".");
  const duplicates = possibleDuplicateRows(prepared.records);
  const outsideYear = years.length > 0 && prepared.records.some(r => !yearForDate(r.date, years));
  const workerNames = [...new Set(prepared.records.map(r => r.workerName).filter((n): n is string => !!n))];
  const workerAccounts = new Map(workerNames.map(name => {
    const key = normalizeWorkerName(name);
    return [key, workers[key] ?? matchWorkerAccount(name, members.data || [])] as const;
  }));
  const rowAccounts = new Map(Object.entries(assignments).map(([row, id]) => [Number(row), id || null]));
  const preview = new Map(prepared.records.map(record => {
    const owner = resolveImportOwner(record, {
      contributorId: contributor || null, hasWorkerColumn: true, workerAccounts, rowAccounts,
    });
    return [record.row, { ...record, owner }] as const;
  }));
  const pageCount = Math.max(1, Math.ceil(combined.rows.length / 10));
  const currentPage = Math.min(page, pageCount - 1);
  const canReview = !!selectedSheets.length && !mappingErrors.length && !prepared.errors.length &&
    !!prepared.records.length && included.rows.length <= 150 && included.headers.length <= 50 &&
    !outsideYear && (!duplicates.size || acknowledged) && (mode !== "admin" || members.isSuccess);

  function reset() {
    setFile(null); setBook(null); setSelected([]); setMappings({}); setActive(""); setDefaultDate("");
    setContributor(""); setWorkers({}); setAssignments({}); setExcluded([]); setAcknowledged(false);
    setPage(0); setConfirm(null); setSubmitted(false); setError(""); setVersion(v => v + 1);
  }
  function resetRows() {
    setAssignments({}); setExcluded([]); setAcknowledged(false); setPage(0); setConfirm(null);
  }
  async function readFile(next: File) {
    reset(); setFile(next); setBusy(true);
    try {
      const form = new FormData();
      form.set("file", next); form.set("allSheets", "true");
      const data: WorkbookPreview = await responseData(await fetch(endpoint, { method: "POST", body: form }));
      const maps = Object.fromEntries(data.worksheets.map(s => [s.sheet, suggestMapping(s.headers)]));
      const initial = data.worksheets.filter(s => s.kind === "records" && maps[s.sheet].includes("name")).map(s => s.sheet);
      setBook(data); setMappings(maps); setSelected(initial);
      setActive(initial[0] || data.worksheets.find(s => s.kind === "records")?.sheet || "");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to read workbook."); }
    finally { setBusy(false); }
  }
  function toggleSheet(name: string, checked: boolean) {
    setSelected(old => checked ? [...old, name] : old.filter(s => s !== name));
    setActive(name); resetRows();
  }
  function review() {
    if (!canReview) return;
    setConfirm({
      headers: included.headers, rows: included.rows, mapping: included.mapping, defaultDate,
      contributorId: contributor, rowAssignments: mode === "admin"
        ? [...preview.values()].map(r => ({ row: r.row, contributorId: r.owner })) : [],
      confirmed: true, importId: crypto.randomUUID(),
    });
  }
  async function submit() {
    if (!confirm) return;
    setSubmitted(true); setBusy(true); setError("");
    try {
      const result = await responseData(await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(confirm),
      }));
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin-evangelism"] }),
        client.invalidateQueries({ queryKey: ["evangelism"] }),
      ]);
      toast.success("Imported " + result.count + " evangelism records.");
      setOpen(false); reset();
    } catch (err) { setError(err instanceof Error ? err.message : "Import failed. Retry the same import."); }
    finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={value => { if (!busy) { setOpen(value); if (!value) reset(); } }}>
    <DialogTrigger asChild><Button className="bg-[#634832] text-white hover:bg-[#4d3827]"><Upload size={16} /> Import Excel</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>Import evangelism records</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Select worksheets, review their mappings and confirm up to 150 records per import. Maximum file size 5 MB.</p>
      {!confirm && <div className="space-y-4">
        <label className="block space-y-2 text-sm font-medium">
          <span className="flex items-center gap-2"><FileSpreadsheet size={16} /> Excel workbook</span>
          <Input key={version} type="file" accept=".xlsx" disabled={busy} onChange={e => {
            const next = e.target.files?.[0]; if (next) void readFile(next);
          }} />
        </label>
        {file && <p className="break-all text-sm text-muted-foreground">{file.name}</p>}
        {book && <>
          <section className="space-y-2 rounded-xl border p-3">
            <h3 className="font-semibold">Worksheets</h3>
            <p className="text-sm text-muted-foreground">Record tabs with a recognized Name column are selected automatically. Summary and empty tabs are skipped.</p>
            {book.worksheets.map(s => <div key={s.sheet} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={selected.includes(s.sheet)} disabled={s.kind !== "records"} onChange={e => toggleSheet(s.sheet, e.target.checked)} />
                <span>{s.sheet.trim()}</span>
              </label>
              <span className="text-muted-foreground">{s.kind === "records" ? s.rows.length + " rows" : s.issue || s.kind}</span>
              {s.kind === "records" && <button type="button" className="underline" onClick={() => setActive(s.sheet)}>Review mapping</button>}
            </div>)}
          </section>
          {current?.kind === "records" && <section className="space-y-2 rounded-xl border p-3">
            <h3 className="font-semibold">Column mapping · {current.sheet}</h3>
            <p className="text-sm text-muted-foreground">Each worksheet has its own mapping. Additional fields are retained.</p>
            {current.headers.map((header, i) => <label key={i} className="grid grid-cols-2 items-center gap-2 text-sm">
              <span className="break-words">{header}</span>
              <select className="min-w-0 rounded-md border bg-background p-2" value={mappings[current.sheet]?.[i]} onChange={e => {
                setMappings(old => ({ ...old, [current.sheet]: old[current.sheet].map((f, j) => i === j ? e.target.value as ImportField : f) }));
                resetRows();
              }}>{importFields.map(f => <option key={f} value={f}>{fieldLabels[f]}</option>)}</select>
            </label>)}
            {profileColumns(current.headers, current.rows, mappings[current.sheet] || [], book.schemaHistory || [])
              .filter(c => c.warnings.length > 0).map(c => <p key={c.index} className="text-sm text-amber-700">{c.label} · {c.warnings.join(" ")}</p>)}
          </section>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Default date for blank dates
              <Input type="date" value={defaultDate} onChange={e => setDefaultDate(e.target.value)} />
            </label>
            {mode === "admin" && <label className="space-y-1 text-sm font-medium">Default account
              <select className="w-full rounded-md border bg-background p-2" value={contributor} onChange={e => setContributor(e.target.value)}>
                <option value="">General ministry report</option>
                {members.data?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>}
          </div>
          {members.isError && <p role="alert">Could not load members. <button className="underline" onClick={() => members.refetch()}>Retry</button></p>}
          {mode === "admin" && workerNames.length > 0 && <section className="space-y-2">
            <h3 className="font-semibold">Match workers to accounts</h3>
            {workerNames.map(name => <label key={name} className="grid grid-cols-2 items-center gap-2 text-sm">
              <span>{name}</span><select className="min-w-0 rounded-md border bg-background p-2" value={workerAccounts.get(normalizeWorkerName(name)) || ""}
                onChange={e => { setWorkers(old => ({ ...old, [normalizeWorkerName(name)]: e.target.value })); }}>
                <option value="">General ministry report</option>
                {members.data?.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
              </select>
            </label>)}
          </section>}
          <section className="space-y-2">
            <h3 className="font-semibold">Combined preview</h3>
            <p className="text-sm text-muted-foreground">{included.rows.length} selected rows across {selectedSheets.length} tabs. Uncheck any row to exclude it.</p>
            {mappingErrors.map(message => <p key={message} className="text-sm text-red-700">{message}</p>)}
            {prepared.errors.slice(0, 8).map((message, i) => <p key={i} className="text-sm text-red-700">{message}</p>)}
            {outsideYear && <p className="text-sm text-red-700">Some dates fall outside configured ministry years.</p>}
            {(included.rows.length > 150 || included.headers.length > 50) && <p className="text-sm text-red-700">Select at most 150 rows and 50 combined columns.</p>}
            {combined.rows.slice(currentPage * 10, (currentPage + 1) * 10).map(row => {
              const record = preview.get(row.row);
              const isExcluded = excluded.includes(row.row);
              return <div key={row.row} className="space-y-2 rounded-lg border p-3 text-sm">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={!isExcluded} onChange={e => {
                    setExcluded(old => e.target.checked ? old.filter(id => id !== row.row) : [...old, row.row]); setAcknowledged(false);
                  }} />
                  {row.sourceSheet} · Row {row.sourceRow} · {record?.name || row.values[0] || "Invalid row"}
                </label>
                {!isExcluded && record && <>
                  <p className="text-muted-foreground">{record.date} · {record.status || "No status"} · {yearForDate(record.date, years)?.name || "Legacy / unassigned"}</p>
                  {duplicates.has(row.row) && <p className="text-amber-700">Possible duplicate name with matching or missing phone. Review before importing.</p>}
                  {mode === "admin" && <label className="grid gap-1">Save to account
                    <select className="w-full rounded-md border bg-background p-2" value={record.owner || ""} onChange={e => setAssignments(old => ({ ...old, [row.row]: e.target.value }))}>
                      <option value="">General ministry report</option>
                      {members.data?.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
                    </select>
                  </label>}
                  {mode === "member" && <p>Saved to your signed-in account</p>}
                  <details><summary className="cursor-pointer">Record fields</summary>
                    <dl className="mt-2 space-y-1 break-words">
                      {([["Phone", record.phone], ["Address", record.address], ["Gender", record.gender], ["Notes", record.notes], ["Worker", record.workerName], ...record.extraFields.map(f => [f.label, f.value])] as (string | null)[][])
                        .filter(([, value]) => !!value).map(([label, value], i) => <div key={i}><dt className="inline font-medium">{label} · </dt><dd className="inline">{value}</dd></div>)}
                    </dl>
                  </details>
                </>}
              </div>;
            })}
            {pageCount > 1 && <div className="flex items-center justify-between">
              <Button variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
              <span>Page {currentPage + 1} of {pageCount}</span>
              <Button variant="outline" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</Button>
            </div>}
            {!!duplicates.size && <label className="flex items-start gap-2 text-sm text-amber-700">
              <input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} />
              I reviewed the possible duplicates and want to keep the remaining rows.
            </label>}
          </section>
        </>}
      </div>}
      {confirm && <section className="space-y-2 rounded-xl border p-4">
        <h3 className="font-semibold">Confirm database import</h3>
        <p>{confirm.rows.length} records from {selectedSheets.length} worksheets will be saved to Firestore.</p>
        {selectedSheets.map(({ sheet }) => <p key={sheet.sheet} className="text-sm">{sheet.sheet} · {confirm.rows.filter(r => r.sourceSheet === sheet.sheet).length} records</p>)}
        {mode === "admin" && [...new Set([...preview.values()].map(r => r.owner))].map(owner => <p key={owner || "general"} className="text-sm">
          {owner ? members.data?.find(m => m.id === owner)?.name || owner : "General ministry report"} · {[...preview.values()].filter(r => r.owner === owner).length} records
        </p>)}
      </section>}
      {error && <p role="alert" className="whitespace-pre-wrap text-sm text-red-700">{error}</p>}
      {submitted && error && <p className="text-sm">Retry uses the same import ID to avoid duplicate writes.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {confirm && !submitted && <Button variant="outline" onClick={() => setConfirm(null)}>Back to preview</Button>}
        {confirm ? <Button disabled={busy} onClick={submit}>{busy ? "Importing..." : submitted ? "Retry import" : "Confirm and import"}</Button>
          : <Button disabled={busy || !canReview} onClick={review}>Review and confirm</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
