import { useQuery } from "@tanstack/react-query";
import { getFollowUpByMonth, getAllFollowUpsByUser } from "./api";
import { useMinistryYear } from "@/features/ministryYear/context";
import type { FollowUp } from "./types";

function useYearSelection() {
  const { includes } = useMinistryYear();
  return (rows: FollowUp[]) => rows.filter(row => includes(row.ministryYearId, row.followUpDate));
}
export function useFollowUp(userId: string, monthKey: string) {
  const select = useYearSelection();
  return useQuery({
    queryKey: ["follow-up", userId, monthKey],
    queryFn: () => getFollowUpByMonth(userId, monthKey),
    enabled: !!userId && !!monthKey, staleTime: Infinity, select,
  });
}
export function useGetAllFollowUpByUser(userId: string) {
  const select = useYearSelection();
  return useQuery({
    queryKey: ["follow-up", userId],
    queryFn: () => getAllFollowUpsByUser(userId),
    enabled: !!userId, staleTime: Infinity, select,
  });
}