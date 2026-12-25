export interface AdminEvangelismRecord {
  id: string;
  sessionId: string;
  ministryYearId?: string | null;
  name: string;
  phone: string;
  address: string;
  notes: string;
  status: string;
  gender: string;
  date: string | null;
  contributorId: string;
  contributorName: string;
  imported?: boolean;
  workerName?: string | null;
  extraFields?: { label: string; value: string }[];
}