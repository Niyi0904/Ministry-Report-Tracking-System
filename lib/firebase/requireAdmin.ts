import { cookies } from "next/headers";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

export async function getAdminIdentity(): Promise<{ access: "unauthenticated" | "forbidden" } | { access: "admin"; uid: string }> {
  const session = (await cookies()).get("session")?.value;
  if (!session) return { access: "unauthenticated" };
  let uid: string;
  try {
    uid = (await adminAuth.verifySessionCookie(session, true)).uid;
  } catch {
    return { access: "unauthenticated" };
  }
  const profile = await adminDb.collection("users").doc(uid).get();
  return profile.data()?.status === "admin" ? { access: "admin", uid } : { access: "forbidden" };
}

export async function getAdminAccess() {
  return (await getAdminIdentity()).access;
}