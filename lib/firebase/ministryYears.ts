import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { ministryDateKey, validDateKey, yearForDate, type MinistryYear, type MinistryYearSettings } from "@/features/ministryYear/types";

export async function getSessionUid() {
  const session = (await cookies()).get("session")?.value;
  if (!session) return null;
  try { return (await adminAuth.verifySessionCookie(session, true)).uid; }
  catch { return null; }
}
export async function getMinistryYearSettings(): Promise<MinistryYearSettings> {
  const [snapshot, settings] = await Promise.all([
    adminDb.collection("ministryYears").get(),
    adminDb.collection("ministrySettings").doc("current").get(),
  ]);
  const years = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as MinistryYear))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { years, activeYearId: settings.data()?.activeYearId || null };
}
export class MinistryYearError extends Error {}

export async function resolveRecordYears(dates: unknown[]) {
  const { years } = await getMinistryYearSettings();
  const ids = dates.map(date => {
    const key = ministryDateKey(date);
    if (!validDateKey(key)) throw new MinistryYearError("A valid record date is required.");
    return yearForDate(key, years)?.id || null;
  });
  if (years.length && ids.some(id => !id)) {
    throw new MinistryYearError("The record date must fall within a configured ministry year.");
  }
  return ids;
}