import { useQuery } from "@tanstack/react-query";
import { db } from "@/lib/firebase/firestore";
import { collection, query, where, getDocs, collectionGroup } from "firebase/firestore";
import { useMinistryYear } from "@/features/ministryYear/context";
import type { PrayerParticipation } from "./types";

export const useGetPrayerChainByMonth = (monthKey: string) => useQuery({
  queryKey: ["prayer-chain", monthKey],
  queryFn: async () => {
    const snap = await getDocs(query(collection(db, "prayer-chain"), where("monthKey", "==", monthKey)));
    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },
  enabled: !!monthKey, staleTime: Infinity,
});

export const useGetMyParticipation = (userId: string) => {
  const { includes } = useMinistryYear();
  return useQuery<PrayerParticipation[]>({
    queryKey: ["my-participation", userId],
    queryFn: async () => {
      const snap = await getDocs(query(collectionGroup(db, "participants"), where("uid", "==", userId.trim())));
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data(), dateKey: doc.data().dateKey || doc.ref.parent.parent?.id })) as PrayerParticipation[];
    },
    enabled: !!userId, staleTime: Infinity,
    select: rows => rows.filter(row => includes(row.ministryYearId, row.dateKey || row.date)),
  });
};