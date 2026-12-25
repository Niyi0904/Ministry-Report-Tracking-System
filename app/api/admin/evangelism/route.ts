import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getAdminAccess } from "@/lib/firebase/requireAdmin";
import type { AdminEvangelismRecord } from "@/features/evangelism/adminTypes";

function asISODate(value: unknown): string | null {
  const date = value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function"
    ? value.toDate() : value instanceof Date ? value : null;
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

export async function GET(req: Request) {
  try {
    const access = await getAdminAccess();
    if (access !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: access === "unauthenticated" ? 401 : 403 });
    }

    const month = new URL(req.url).searchParams.get("month");
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json({ error: "Invalid month" }, { status: 400 });
    }

    const collection = adminDb.collection("souls");
    const snapshot = await (month ? collection.where("monthKey", "==", month) : collection).get();
    const contributorIds = [...new Set(snapshot.docs.map((doc) => doc.data().userId).filter((id): id is string => typeof id === "string" && !!id && !id.includes("/")))];
    const names = new Map<string, string>();
    for (let start = 0; start < contributorIds.length; start += 100) {
      const refs = contributorIds.slice(start, start + 100).map((id) => adminDb.collection("users").doc(id));
      const profiles = await adminDb.getAll(...refs);
      for (const profile of profiles) {
        const data = profile.data();
        const name = data?.displayName || [data?.firstName, data?.lastName].filter(Boolean).join(" ");
        if (name) names.set(profile.id, name);
      }
    }

    const records: AdminEvangelismRecord[] = snapshot.docs.map((doc) => {
      const data = doc.data();
      const contributorId = typeof data.userId === "string" ? data.userId : "";
      return {
        id: doc.id,
        sessionId: data.evangelismId || "",
        ministryYearId: data.ministryYearId || null,
        name: data.name || "",
        phone: data.phone || "",
        address: data.address || "",
        notes: data.notes || "",
        status: data.status || "",
        gender: data.gender || "",
        date: asISODate(data.evangelismDate),
        contributorId,
        contributorName: names.get(contributorId) || (typeof data.workerName === "string" ? data.workerName : ""),
        imported: Boolean(data.importId),
        workerName: typeof data.workerName === "string" ? data.workerName : null,
        extraFields: Array.isArray(data.extraFields) ? data.extraFields.filter((f: { label?: unknown; value?: unknown }) => f && typeof f.label === "string" && typeof f.value === "string") : [],
      };
    });
    records.sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.name.localeCompare(b.name));
    return NextResponse.json({ records }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Admin evangelism read failed", error);
    return NextResponse.json({ error: "Unable to load evangelism records" }, { status: 500 });
  }
}