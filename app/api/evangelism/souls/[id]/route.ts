import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSessionUid, MinistryYearError, resolveRecordYears } from "@/lib/firebase/ministryYears";
import { ministryDateKey } from "@/features/ministryYear/types";
import { matchesLegacySoul, validateSoulEdit } from "@/features/evangelism/editData";

export const runtime = "nodejs";
class EditError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const uid = await getSessionUid();
  if (!uid) return NextResponse.json({ error: "Sign in to edit records." }, { status: 401 });
  const { id } = await context.params;
  if (!id || id.includes("/")) return NextResponse.json({ error: "Invalid record ID." }, { status: 400 });
  const body = await req.json().catch(() => null);
  const values = validateSoulEdit(body);
  if (!values) return NextResponse.json({ error: "Check the record fields and date." }, { status: 400 });

  try {
    await adminDb.runTransaction(async tx => {
      const ref = adminDb.collection("souls").doc(id);
      const snap = await tx.get(ref);
      if (!snap.exists) throw new EditError("Record not found.", 404);
      const data = snap.data()!;
      if (data.userId !== uid) {
        const actor = await tx.get(adminDb.collection("users").doc(uid));
        if (actor.data()?.status !== "admin") throw new EditError("You cannot edit this record.", 403);
      }
      if (typeof data.evangelismId !== "string" || !data.evangelismId || data.evangelismId.includes("/")) {
        throw new EditError("This record has no valid evangelism session.", 409);
      }
      const sessionRef = adminDb.collection("evangelism").doc(data.evangelismId);
      const session = await tx.get(sessionRef);
      if (!session.exists) throw new EditError("The original evangelism session was not found.", 409);
      const nestedRef = sessionRef.collection("souls").doc(id);
      const direct = await tx.get(nestedRef);
      let originalRef = nestedRef;
      let nestedData = direct.data();
      if (!direct.exists) {
        const legacy = await tx.get(sessionRef.collection("souls"));
        const matches = legacy.docs.filter(doc => matchesLegacySoul(data, doc.data()));
        if (matches.length !== 1) throw new EditError("The original session entry could not be matched safely. Contact an administrator.", 409);
        originalRef = matches[0].ref;
        nestedData = matches[0].data();
      }
      const dateChanged = ministryDateKey(data.evangelismDate) !== values.date;
      // Resolve the ministry year before writing. The settings are read separately.
      const yearId = dateChanged ? (await resolveRecordYears([values.date]))[0] : data.ministryYearId ?? null;
      const now = new Date();
      const details = {
        name: values.name, phone: values.phone || null, address: values.address || null,
        gender: values.gender || null, status: values.status || null, notes: values.notes || null,
        extraFields: values.extraFields, updatedAt: now,
      };
      if (dateChanged) {
        const nextSession = adminDb.collection("evangelism").doc();
        const date = new Date(values.date + "T00:00:00.000Z");
        const monthKey = values.date.slice(0, 7);
        const sessionData = session.data()!;
        if (typeof sessionData.totalSouls !== "number" || sessionData.totalSouls < 1) {
          throw new EditError("The original session count needs review before moving this record.", 409);
        }
        tx.set(nextSession, {
          userId: data.userId ?? null, workerName: data.workerName ?? null, ministryYearId: yearId,
          evangelismDate: date, monthKey, totalSouls: 1, createdAt: now, updatedAt: now,
        });
        tx.update(sessionRef, { totalSouls: sessionData.totalSouls - 1, updatedAt: now });
        tx.delete(originalRef);
        tx.set(nextSession.collection("souls").doc(id), { ...nestedData, ...details, ministryYearId: yearId });
        tx.update(ref, { ...details, evangelismId: nextSession.id, evangelismDate: date, monthKey, ministryYearId: yearId });
      } else {
        tx.set(originalRef, { ...nestedData, ...details }, { merge: true });
        tx.update(ref, details);
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof EditError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof MinistryYearError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Evangelism edit failed", error);
    return NextResponse.json({ error: "Unable to save this record." }, { status: 500 });
  }
}
