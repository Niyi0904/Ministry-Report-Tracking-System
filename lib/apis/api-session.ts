import { auth } from "@/lib/firebase/auth";

export default async function createSession() {
  const idToken = await auth.currentUser?.getIdToken();

  if (!idToken) {
    throw new Error("Missing ID token");
  }

  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ idToken }),
  });

  if (!res.ok) {
    throw new Error("Failed to create session");
  }
}
