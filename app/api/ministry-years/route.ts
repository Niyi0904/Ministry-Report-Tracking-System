import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getAdminIdentity } from "@/lib/firebase/requireAdmin";
import { getMinistryYearSettings, getSessionUid } from "@/lib/firebase/ministryYears";
import { validDateKey, yearsOverlap, type MinistryYear } from "@/features/ministryYear/types";

export const runtime = "nodejs";
export async function GET() {
  try {
    if (!await getSessionUid()) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    return NextResponse.json(await getMinistryYearSettings(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Ministry year read failed", error);
    return NextResponse.json({ error: "Unable to load ministry years" }, { status: 500 });
  }
}
export async function POST(req: Request) {
  try {
    const identity = await getAdminIdentity();
    if (identity.access !== "admin") return NextResponse.json({ error: "Admin access required" }, { status: identity.access === "unauthenticated" ? 401 : 403 });
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const { startDate, endDate } = body;
    if (!name || name.length > 100 || typeof startDate !== "string" || typeof endDate !== "string" ||
      !validDateKey(startDate) || !validDateKey(endDate) || startDate > endDate) {
      return NextResponse.json({ error: "Enter a name and a valid date range." }, { status: 400 });
    }
    const ref = adminDb.collection("ministryYears").doc();
    const settingsRef = adminDb.collection("ministrySettings").doc("current");
    const result = await adminDb.runTransaction(async tx => {
      const [existing, settings] = await Promise.all([tx.get(adminDb.collection("ministryYears")), tx.get(settingsRef)]);
      const years = existing.docs.map(doc => ({ ...doc.data(), id: doc.id } as MinistryYear));
      if (years.some(y => yearsOverlap(startDate, endDate, y))) return "overlap";
      // Reading the settings document serializes concurrent year creations.
      const includeLegacy = years.length === 0 && body.includeLegacy === true;
      tx.set(ref, { name, startDate, endDate, includeLegacy, createdBy: identity.uid, createdAt: new Date() });
      tx.set(settingsRef, { ...settings.data(), activeYearId: ref.id }, { merge: true });
      return "created";
    });
    if (result === "overlap") return NextResponse.json({ error: "Ministry year dates overlap an existing year." }, { status: 409 });
    return NextResponse.json({ id: ref.id }, { status: 201 });
  } catch (error) {
    console.error("Ministry year creation failed", error);
    return NextResponse.json({ error: "Unable to create ministry year" }, { status: 500 });
  }
}