// app/api/auth/verify-session/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { ministryDateKey } from "@/features/ministryYear/types";
import { MinistryYearError, resolveRecordYears } from "@/lib/firebase/ministryYears";
import type { SoulInput } from "@/features/evangelism/types";


export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("session")?.value;

    if (!sessionCookie) {
      return new Response("Unauthorized", { status: 401 });
    }

    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true)
    const userId = decoded.uid;

    const { evangelismDate, souls } = await req.json();

    if (!souls?.length) {
      return new Response("No souls provided", { status: 400 });
    }

    const date = new Date(evangelismDate);
    const [ministryYearId] = await resolveRecordYears([evangelismDate]);
    const monthKey = ministryDateKey(date).slice(0, 7);

    const batch = adminDb.batch();

    // 1️⃣ Evangelism document
    const evangelismRef = adminDb.collection("evangelism").doc();

    batch.set(evangelismRef, {
      userId,
      ministryYearId,
      evangelismDate: date,
      monthKey,
      totalSouls: souls.length,
      createdAt: new Date()
    });

    // 2️⃣ Souls
    souls.forEach((soul: SoulInput) => {
      // Global soul
      const globalSoulRef =
        adminDb.collection("souls").doc();
      // Use the same ID in both collections so edits can update both copies.
      const evangelismSoulRef = evangelismRef.collection("souls").doc(globalSoulRef.id);

      const soulData = {
        userId,
        ministryYearId,
        evangelismId: evangelismRef.id,
        evangelismDate: date,
        monthKey,

        name: soul.name,
        phone: soul.phone || null,
        address: soul.address || null,
        gender: soul.gender || "male",
        status: soul.status || null,
        notes: soul.notes || null,

        createdAt: new Date()
      };

      batch.set(evangelismSoulRef, {
        ministryYearId,
        name: soul.name,
        phone: soul.phone || null,
        address: soul.address || null,
        status: soul.status || null,
        gender: soul.gender || "male",
        notes: soul.notes || null,
        createdAt: new Date()
      });

      batch.set(globalSoulRef, soulData);
    });

    await batch.commit();

    return Response.json({
      success: true,
      evangelismId: evangelismRef.id
    });

  } catch (err) {
    if (err instanceof MinistryYearError) return NextResponse.json({ message: err.message }, { status: 400 });
    console.error(err);
    return new Response("Server error", { status: 500 });
  }
}
