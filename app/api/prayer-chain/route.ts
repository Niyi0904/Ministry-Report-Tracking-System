import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSessionUid, MinistryYearError, resolveRecordYears } from "@/lib/firebase/ministryYears";
import { validDateKey } from "@/features/ministryYear/types";

export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const uid = await getSessionUid();
    if (!uid) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
    const { dateKey, from, to } = await req.json();
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (typeof dateKey !== "string" || !validDateKey(dateKey) || typeof from !== "string" || typeof to !== "string" || !time.test(from) || !time.test(to)) {
      return NextResponse.json({ message: "Enter a valid date and times." }, { status: 400 });
    }
    const [ministryYearId] = await resolveRecordYears([dateKey]);
    const profile = await adminDb.collection("users").doc(uid).get();
    if (!profile.exists) return NextResponse.json({ message: "User profile not found." }, { status: 404 });
    const data = profile.data() || {};
    const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
    const duration = (minutes(to) - minutes(from) + 1440) % 1440;
    const date = new Date(dateKey + "T00:00:00.000Z");
    const monthKey = dateKey.slice(0, 7);
    const dayRef = adminDb.collection("prayer-chain").doc(dateKey);
    const participantRef = dayRef.collection("participants").doc(uid);
    const result = await adminDb.runTransaction(async tx => {
      const [day, existing] = await Promise.all([tx.get(dayRef), tx.get(participantRef)]);
      if (existing.exists && (existing.data()?.ministryYearId || null) !== ministryYearId) return false;
      if (!day.exists) tx.set(dayRef, { date, dateKey, monthKey, dayLabel: "Day " + Number(dateKey.slice(-2)), createdAt: new Date() });
      tx.set(participantRef, {
        uid, firstName: data.firstName || "", lastName: data.lastName || "", email: data.email || "",
        phone: data.phone || "", discipledBy: data.discipledBy || null, from, to, duration,
        status: "present", date, dateKey, monthKey, ministryYearId, createdAt: new Date(),
      });
      return true;
    });
    if (!result) return NextResponse.json({ message: "A prayer record already exists for this date in another year." }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof MinistryYearError) return NextResponse.json({ message: error.message }, { status: 400 });
    console.error("Prayer record failed", error);
    return NextResponse.json({ message: "Unable to record prayer." }, { status: 500 });
  }
}