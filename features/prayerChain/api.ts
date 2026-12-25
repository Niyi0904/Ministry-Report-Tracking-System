import { format } from "date-fns";

export const recordPrayerParticipation = async (_userId: string, _userData: unknown, formData: { from: string; to: string; date: Date }) => {
  const response = await fetch("/api/prayer-chain", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dateKey: format(formData.date, "yyyy-MM-dd"), from: formData.from, to: formData.to }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Unable to record prayer.");
  return data;
};