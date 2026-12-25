"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";

export interface MemberSummary {
  uid: string;
  name: string;
  email: string;
  status: string;
  branch: string;
  cell: string;
}

export function MembersDirectory({ members }: { members: MemberSummary[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const statuses = [...new Set(members.map(member => member.status).filter(Boolean))].sort();
  const query = search.trim().toLowerCase();
  const filtered = members.filter(member => (!status || member.status === status) &&
    (!query || [member.name, member.email, member.branch, member.cell].some(value => value.toLowerCase().includes(query))));

  return <main className="space-y-5 p-4 md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Users size={16} /> Admin</div>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Members</h1>
        <p className="text-sm text-muted-foreground">Browse members registered in the ministry.</p>
      </div>
      <Link href="/onboarding" className="inline-flex items-center gap-2 rounded-lg bg-secondary-bg px-4 py-2 text-sm font-semibold text-white"><UserPlus size={16} /> Onboard member</Link>
    </div>
    <section className="overflow-hidden rounded-xl border bg-white text-gray-900">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-md border px-3 py-2 text-gray-500">
          <Search size={17} />
          <input aria-label="Search members" placeholder="Search name, email, branch or cell" value={search} onChange={e => setSearch(e.target.value)} className="w-full bg-transparent text-sm text-gray-900 outline-none" />
        </label>
        <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)} className="rounded-md border bg-white px-3 py-2 text-sm">
          <option value="">All statuses</option>
          {statuses.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600"><tr>{["Member", "Status", "Branch", "Cell"].map(label => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody>
            {filtered.map(member => <tr key={member.uid} className="border-t">
              <td className="px-4 py-3"><div className="font-medium">{member.name}</div><div className="text-xs text-gray-500">{member.email || "—"}</div></td>
              <td className="px-4 py-3">{member.status || "—"}</td>
              <td className="px-4 py-3">{member.branch || "—"}</td>
              <td className="px-4 py-3">{member.cell || "—"}</td>
            </tr>)}
            {!filtered.length && <tr><td colSpan={4} className="p-8 text-center text-gray-500">{members.length ? "No members match your filters." : "No members found."}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="border-t px-4 py-3 text-xs text-gray-500">Showing {filtered.length} of {members.length} members</p>
    </section>
  </main>;
}
