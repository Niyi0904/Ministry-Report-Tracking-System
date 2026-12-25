import { useQuery } from "@tanstack/react-query";
import { getEvangelismByMonth, getAllEvangelismsByUser } from "./api";
import { useMinistryYear } from "@/features/ministryYear/context";
import type { Evangelism } from "./types";

function useYearSelection() {
  const { includes } = useMinistryYear();
  return (rows: Evangelism[]) => rows.filter(row => includes(row.ministryYearId, row.evangelismDate));
}
export function useEvangelism(userId: string, monthKey: string) {
  const select = useYearSelection();
  return useQuery({
    queryKey: ["evangelism", userId, monthKey],
    queryFn: () => getEvangelismByMonth(userId, monthKey),
    enabled: !!userId && !!monthKey, staleTime: Infinity, select,
  });
}
export function useGetAllEvangelismsByUser(userId: string) {
  const select = useYearSelection();
  return useQuery({
    queryKey: ["evangelism", userId],
    queryFn: () => getAllEvangelismsByUser(userId),
    enabled: !!userId, staleTime: Infinity, select,
  });
}