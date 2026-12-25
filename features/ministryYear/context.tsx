"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { belongsToYear, type MinistryYear, type MinistryYearSettings } from "./types";

interface YearContext {
  years: MinistryYear[];
  year: MinistryYear | null;
  activeYearId: string | null;
  selectedId: string;
  selectYear: (id: string | null) => void;
  includes: (yearId: string | null | undefined, date: unknown) => boolean;
}
const Context = createContext<YearContext | null>(null);

export function MinistryYearProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<string | null>(null);
  const query = useQuery<MinistryYearSettings>({
    queryKey: ["ministry-years"],
    queryFn: async () => {
      const response = await fetch("/api/ministry-years", { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to load ministry years.");
      return response.json();
    },
  });
  if (query.isPending) return <div className="p-6 text-sm text-muted-foreground">Loading ministry year...</div>;
  if (query.isError) return <div role="alert" className="p-6">Unable to load ministry years. <button className="underline" onClick={() => query.refetch()}>Retry</button></div>;
  const { years, activeYearId } = query.data;
  const selectedId = selection || activeYearId || "legacy";
  const year = years.find(y => y.id === selectedId) || null;
  return <Context.Provider value={{
    years, year, activeYearId, selectedId, selectYear: setSelection,
    includes: (id, date) => belongsToYear(id, date, year, years),
  }}>{children}</Context.Provider>;
}
export function useMinistryYear() {
  const value = useContext(Context);
  if (!value) throw new Error("MinistryYearProvider is required");
  return value;
}
export function MinistryYearSelector() {
  const { years, year, activeYearId, selectedId, selectYear } = useMinistryYear();
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm">
    <label className="flex flex-wrap items-center gap-2">
      <span className="font-semibold text-stone-700">Ministry year</span>
      <select className="rounded-md border bg-background px-3 py-1.5" value={selectedId} onChange={e => selectYear(e.target.value === activeYearId ? null : e.target.value)}>
        {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.id === activeYearId ? " (active)" : ""}</option>)}
        <option value="legacy">Unassigned legacy records</option>
      </select>
    </label>
    {year && <span className="text-xs text-stone-500">{year.startDate} to {year.endDate}{year.id !== activeYearId ? " · Historical view" : ""}</span>}
    {!year && <span className="text-xs text-stone-500">Unassigned records · read-only when years are configured</span>}
  </div>;
}
export function MinistryYearContent({ children }: { children: ReactNode }) {
  const { selectedId } = useMinistryYear();
  return <div key={selectedId}>{children}</div>;
}