export interface SoulInput {
  name: string;
  phone?: string;
  address?: string;
  status: "saved" | "saved and filled" | "filled",
  gender: "male" | "female",
  notes?: string,
};

export interface EvangelismFormValues {
  evangelismDate: Date;
  souls: SoulInput[];
};

export interface Soul {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  evangelizedAt?: Date;
  gender: "male" | "female" | null;
  status: "saved" | "saved and filled" | "filled" | null;
  notes?: string;
  createdAt: Date;
  imported?: boolean;
  workerName?: string | null;
  extraFields?: { label: string; value: string }[];
}

export interface Evangelism {
  id: string;
  ministryYearId?: string | null;
  evangelismDate: Date;
  monthKey: string;
  souls: Soul[];
}

export type UpdateSoulPayload = Partial<Omit<Soul, "id" | "createdAt" | "imported">>;
