import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/firebase/requireAdmin";
import { adminDb } from "@/lib/firebase/admin";
import { MembersDirectory, type MemberSummary } from "@/components/members/MembersDirectory";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const access = await getAdminAccess();
  if (access === "unauthenticated") redirect("/login");
  if (access !== "admin") redirect("/dashboard");

  const snapshot = await adminDb.collection("users").get();
  const members: MemberSummary[] = snapshot.docs.map((doc) => {
    const data = doc.data();
    const text = (value: unknown) => typeof value === "string" ? value : "";
    return {
      uid: doc.id,
      name: text(data.displayName) || [text(data.firstName), text(data.lastName)].filter(Boolean).join(" ") || text(data.email) || "Unnamed member",
      email: text(data.email),
      status: text(data.status),
      branch: text(data.churchBranch),
      cell: text(data.cell),
    };
  });
  members.sort((a, b) => a.name.localeCompare(b.name));
  return <MembersDirectory members={members} />;
}
