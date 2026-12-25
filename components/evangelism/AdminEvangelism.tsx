"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMinistryYear } from "@/features/ministryYear/context";
import { defaultYearMonth } from "@/features/ministryYear/types";
import { CalendarDays, ChevronLeft, ChevronRight, Church, CircleCheck, ClipboardList, Eye, Search, Users, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExportButton } from "@/components/ExportButton";
import { EvangelismImport } from "@/components/evangelism/EvangelismImport";
import { SoulEditor } from "@/components/evangelism/SoulEditor";
import { LoadingState } from "@/components/LoadingState";
import StatCard from "@/components/StatCard";
import { buildEvangelismExport } from "@/features/evangelism/exportData";
import { deduplicateEvangelismExport } from "@/features/evangelism/exportDedup";
import type { AdminEvangelismRecord } from "@/features/evangelism/adminTypes";

const statuses = ["saved", "filled", "saved and filled"] as const;
const labels: Record<string, string> = { saved: "Saved", filled: "Filled", "saved and filled": "Saved & Filled" };
const colors: Record<string, string> = {
  saved: "bg-amber-100 text-amber-800",
  filled: "bg-purple-100 text-purple-800",
  "saved and filled": "bg-emerald-100 text-emerald-800",
};
const barColors: Record<string, string> = { saved: "bg-amber-400", filled: "bg-purple-400", "saved and filled": "bg-emerald-500" };
const pageSize = 12;
const emptyRecords: AdminEvangelismRecord[] = [];

function formatDate(value: string | null) {
  if (!value) return "Unknown date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function StatusBadge({ status }: { status: string }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${colors[status] || "bg-stone-100 text-stone-700"}`}>{labels[status] || status || "Unspecified"}</span>;
}
async function loadRecords(month: string): Promise<AdminEvangelismRecord[]> {
  const response = await fetch(`/api/admin/evangelism${month ? `?month=${encodeURIComponent(month)}` : ""}`, { cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 403 ? "Admin access required." : "Unable to load evangelism records.");
  return (await response.json()).records;
}

export function AdminEvangelism() {
  const { year, includes } = useMinistryYear();
  const [month, setMonth] = useState(() => defaultYearMonth(year));
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<AdminEvangelismRecord | null>(null);
  const [editing, setEditing] = useState<AdminEvangelismRecord | null>(null);
  const query = useQuery({ queryKey: ["admin-evangelism", month], queryFn: () => loadRecords(month) });
  const records = useMemo(() => (query.data ?? emptyRecords).filter(r => includes(r.ministryYearId, r.date)), [query.data, includes]);
  const summary = useMemo(() => ({
    sessions: new Set(records.map(r => r.sessionId).filter(Boolean)).size,
    contributors: new Set(records.map(r => r.contributorId).filter(Boolean)).size,
    counts: Object.fromEntries(statuses.map(s => [s, records.filter(r => r.status === s).length])),
  }), [records]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return records.filter(r => (status === "all" || r.status === status) &&
      (!term || [r.name, r.contributorName, r.contributorId].some(v => v.toLowerCase().includes(term))));
  }, [records, search, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const exportSelection = deduplicateEvangelismExport(filtered, r => ({ id: r.id, name: r.name, date: r.date, imported: r.imported }));
  const exportData = buildEvangelismExport(exportSelection.rows.map(r => ({ ...r, workerName: r.workerName || r.contributorName })));
  const changeMonth = (value: string) => { setMonth(value); setPage(0); };

  return (
    <main className="min-h-screen rounded-3xl bg-[#FDFCFB] p-4 md:p-8 space-y-7">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#634832]">
            <span className="rounded-md bg-[#EDE0D5] p-1.5"><Church size={15} /></span> Admin / Ministry oversight
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-stone-900">Evangelism</h1>
          <p className="mt-2 text-sm text-stone-600">Review evangelism activity and records across all members.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-10 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-700">
            <CalendarDays size={17} className="text-[#634832]" />
            <span className="sr-only">Reporting month</span>
            <Input type="month" value={month} onChange={e => changeMonth(e.target.value)} className="h-8 w-auto border-0 p-0 shadow-none focus-visible:ring-0" />
          </label>
          <Button variant="outline" onClick={() => changeMonth(month ? "" : defaultYearMonth(year))}>{month ? "Entire year" : "Default month"}</Button>
          <EvangelismImport />
        </div>
      </header>

      {query.isLoading ? <LoadingState message="Loading ministry records..." /> : query.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
          <p>{query.error.message}</p>
          <Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
        </div>
      ) : <>
        <section aria-label="Evangelism summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Souls reached" value={records.length} icon={<Users size={20} />} color="brown" />
          <StatCard title="Sessions logged" value={summary.sessions} icon={<ClipboardList size={20} />} color="blue" />
          <StatCard title="Contributing members" value={summary.contributors} icon={<UsersRound size={20} />} color="purple" />
          <StatCard title="Saved & filled" value={summary.counts["saved and filled"]} icon={<CircleCheck size={20} />} color="emerald" />
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 md:p-6 shadow-sm" aria-label="Status breakdown">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-stone-900">Status breakdown</h2>
              <p className="text-sm text-stone-500">{month ? "Selected month" : "Selected ministry year"}</p>
            </div>
            <span className="text-sm font-medium text-stone-500">{records.length} records</span>
          </div>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
            {statuses.map(s => <div key={s} className={barColors[s]} style={{ width: `${records.length ? summary.counts[s] / records.length * 100 : 0}%` }} />)}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
            {statuses.map(s => <button key={s} type="button" onClick={() => { setStatus(s); setPage(0); }}
              className="flex items-center gap-2 text-sm text-stone-700 hover:text-[#634832]">
              <span className={`h-2.5 w-2.5 rounded-full ${barColors[s]}`} /> {labels[s]} <strong>{summary.counts[s]}</strong>
            </button>)}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5 md:p-6">
            <div>
              <h2 className="text-lg font-bold text-stone-900">Evangelism records</h2>
              <p className="text-sm text-stone-500">Search and review submissions from across the ministry.</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <ExportButton data={exportData.rows} filename="admin_evangelism" headers={exportData.headers} columns={exportData.columns} className="border-stone-200 bg-white" />
              {exportSelection.removed > 0 && <p className="text-xs text-stone-500">{exportSelection.removed} repeated name(s) excluded from export</p>}
            </div>
          </div>
          <div className="flex flex-col gap-3 border-y border-stone-100 bg-stone-50/60 p-4 md:px-6">
            <div className="relative max-w-md">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <Input aria-label="Search records" placeholder="Search by name or contributing member" value={search}
                onChange={e => { setSearch(e.target.value); setPage(0); }} className="bg-white pl-9" />
            </div>
            <div className="flex flex-wrap gap-1.5" aria-label="Filter by status">
              {["all", ...statuses].map(s => <button key={s} type="button" aria-pressed={status === s}
                onClick={() => { setStatus(s); setPage(0); }}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${status === s ? "border-[#634832] bg-[#634832] text-white" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"}`}>
                {s === "all" ? "All statuses" : labels[s]}
              </button>)}
            </div>
          </div>
          {filtered.length === 0 ? <div className="p-12 text-center text-sm text-stone-500">
            <ClipboardList size={28} className="mx-auto mb-3 text-stone-400" />
            {records.length ? "No records match your filters." : "No evangelism records for this period."}
          </div> : <Table>
            <TableHeader><TableRow className="bg-stone-50">
              <TableHead className="px-6">Name</TableHead><TableHead>Status</TableHead>
              <TableHead>Date reached</TableHead><TableHead>Reached by</TableHead><TableHead><span className="sr-only">Details</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>{visible.map(r => <TableRow key={r.id}>
              <TableCell className="px-6 py-3 font-semibold text-stone-900">{r.name || "Unnamed"}</TableCell>
              <TableCell><StatusBadge status={r.status} /></TableCell>
              <TableCell className="text-stone-600">{formatDate(r.date)}</TableCell>
              <TableCell className="text-stone-600">{r.contributorName || r.contributorId || "Unknown"}</TableCell>
              <TableCell className="pr-5 text-right"><Button variant="ghost" size="sm" onClick={() => setSelected(r)} aria-label={`View details for ${r.name}`}><Eye size={16} /> View</Button></TableCell>
            </TableRow>)}</TableBody>
          </Table>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-5 py-4 text-sm text-stone-600">
            <span>{filtered.length ? `${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, filtered.length)} of ${filtered.length}` : "0 records"}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}><ChevronLeft size={16} /></Button>
              <span>{safePage + 1} / {pageCount}</span>
              <Button variant="outline" size="icon" aria-label="Next page" disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}><ChevronRight size={16} /></Button>
            </div>
          </div>
        </section>
      </>}
      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Evangelism record</DialogTitle></DialogHeader>
          {selected && <div className="space-y-4">
            <div><h3 className="text-xl font-bold">{selected.name || "Unnamed"}</h3><StatusBadge status={selected.status} /></div>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              {[["Date reached", formatDate(selected.date)], ["Reached by", selected.contributorName || selected.contributorId || "Unknown"], ["Gender", selected.gender || "—"], ["Phone", selected.phone || "—"], ["Address", selected.address || "—"], ["Notes", selected.notes || "—"]].map(([label, value]) =>
                <div key={label}><dt className="text-stone-500">{label}</dt><dd className="break-words font-medium text-stone-900">{value}</dd></div>)}
              {selected.extraFields?.map((field, index) => <div key={index}><dt className="text-stone-500">{field.label}</dt><dd className="break-words font-medium text-stone-900">{field.value}</dd></div>)}
            </dl>
            <Button variant="outline" onClick={() => { setEditing(selected); setSelected(null); }}>Edit details</Button>
          </div>}
        </DialogContent>
      </Dialog>
      {editing && <SoulEditor key={editing.id} soul={editing} onClose={() => setEditing(null)} />}
    </main>
  );
}
