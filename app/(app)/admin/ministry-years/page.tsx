import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/firebase/requireAdmin";
import { MinistryYearManager } from "@/components/ministryYear/MinistryYearManager";

export default async function MinistryYearsPage() {
  const access = await getAdminAccess();
  if (access === "unauthenticated") redirect("/login");
  if (access !== "admin") redirect("/dashboard");
  return <MinistryYearManager />;
}