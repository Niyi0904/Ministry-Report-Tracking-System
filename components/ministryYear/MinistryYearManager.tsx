"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMinistryYear } from "@/features/ministryYear/context";
import { validDateKey, yearsOverlap } from "@/features/ministryYear/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function MinistryYearManager() {
  const { years, activeYearId, selectYear } = useMinistryYear();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [includeLegacy, setIncludeLegacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const valid = !!name.trim() && validDateKey(startDate) && validDateKey(endDate) && startDate <= endDate;
  async function create() {
    if (!valid) return;
    if (years.some(y => yearsOverlap(startDate, endDate, y))) { setError("Dates overlap an existing ministry year."); setConfirm(false); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/ministry-years", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startDate, endDate, includeLegacy }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to create year.");
      selectYear(null);
      await client.invalidateQueries({ queryKey: ["ministry-years"] });
      setOpen(false); setConfirm(false); setName(""); setStartDate(""); setEndDate(""); setIncludeLegacy(false);
      toast.success("New ministry year is active.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to create year."); }
    finally { setBusy(false); }
  }
  return <main className="space-y-6 rounded-3xl bg-[#FDFCFB] p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-widest text-[#634832]">Admin</p>
        <h1 className="mt-2 text-3xl font-bold">Ministry years</h1>
        <p className="mt-2 text-sm text-muted-foreground">Manage reporting periods and preserve previous years.</p></div>
      <Dialog open={open} onOpenChange={v => { if (!busy) { setOpen(v); setConfirm(false); setError(""); } }}>
        <DialogTrigger asChild><Button className="bg-[#634832] text-white">Create ministry year</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>{confirm ? "Confirm new ministry year" : "Create ministry year"}</DialogTitle></DialogHeader>
          {confirm ? <div className="space-y-4">
            <p className="text-sm">Activate <strong>{name}</strong> from {startDate} to {endDate}? The new year starts with zero assigned records. Existing records remain in their previous year.</p>
            {includeLegacy && !years.length && <p className="text-sm text-amber-700">Existing unassigned records within this date range will appear in this first year.</p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Back</Button>
              <Button disabled={busy} onClick={create}>{busy ? "Creating..." : "Confirm and activate"}</Button></div>
          </div> : <form className="space-y-4" onSubmit={e => { e.preventDefault(); setError(""); setConfirm(true); }}>
            <label className="grid gap-1 text-sm">Year name<Input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Enter ministry year name" /></label>
            <label className="grid gap-1 text-sm">Start date<Input required type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
            <label className="grid gap-1 text-sm">End date<Input required type="date" value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
            {!years.length && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={includeLegacy} onChange={e => setIncludeLegacy(e.target.checked)} />
              Include existing unassigned records within this first year&#39;s dates</label>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={!valid}>Review year</Button>
          </form>}
        </DialogContent>
      </Dialog>
    </header>
    <section className="space-y-3 rounded-2xl border bg-white p-5">
      <h2 className="text-lg font-bold">Reporting periods</h2>
      {!years.length && <p className="text-sm text-muted-foreground">No ministry years configured. Existing records remain available as legacy records.</p>}
      {years.map(y => <div key={y.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
        <div><p className="font-semibold">{y.name}</p><p className="text-sm text-muted-foreground">{y.startDate} to {y.endDate}</p></div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{y.id === activeYearId ? "Active" : "Historical"}</span>
      </div>)}
    </section>
  </main>;
}