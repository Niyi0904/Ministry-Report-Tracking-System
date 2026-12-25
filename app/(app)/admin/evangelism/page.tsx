import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/firebase/requireAdmin";
import { AdminEvangelism } from "@/components/evangelism/AdminEvangelism";

export default async function AdminEvangelismPage() {
  const access = await getAdminAccess();
  if (access === "unauthenticated") redirect("/login");
  if (access !== "admin") redirect("/dashboard");
  return <AdminEvangelism />;
}