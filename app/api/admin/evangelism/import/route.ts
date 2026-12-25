import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getAdminIdentity } from "@/lib/firebase/requireAdmin";
import { handleEvangelismImport } from "@/lib/firebase/evangelismImport";

export const runtime = "nodejs";

export async function GET() {
  try {
    const identity = await getAdminIdentity();
    if (identity.access !== "admin") return NextResponse.json({ error: "Admin access required" }, { status: identity.access === "unauthenticated" ? 401 : 403 });
    const snapshot = await adminDb.collection("users").get();
    const members = snapshot.docs.map(doc => {
      const data = doc.data();
      return { id: doc.id, name: data.displayName || [data.firstName, data.lastName].filter(Boolean).join(" ") || doc.id };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return NextResponse.json({ members }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Import members failed", error);
    return NextResponse.json({ error: "Unable to load members" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const identity = await getAdminIdentity();
    if (identity.access !== "admin") return NextResponse.json({ error: "Admin access required" }, { status: identity.access === "unauthenticated" ? 401 : 403 });
    return await handleEvangelismImport(req, identity.uid);
  } catch (error) {
    console.error("Admin import authorization failed", error);
    return NextResponse.json({ error: "Unable to verify access." }, { status: 500 });
  }
}
