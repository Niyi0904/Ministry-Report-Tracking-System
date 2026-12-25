import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { handleEvangelismImport } from "@/lib/firebase/evangelismImport";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = (await cookies()).get("session")?.value;
  if (!session) return NextResponse.json({ error: "Sign in to import records." }, { status: 401 });
  let uid: string;
  try {
    uid = (await adminAuth.verifySessionCookie(session, true)).uid;
  } catch {
    return NextResponse.json({ error: "Sign in to import records." }, { status: 401 });
  }
  // The account is taken from the verified session, never from the workbook or request body.
  return handleEvangelismImport(req, uid, uid);
}
