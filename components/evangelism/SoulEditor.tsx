"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateSoul } from "@/features/evangelism/mutations";
import { validateSoulEdit, type SoulEditValues } from "@/features/evangelism/editData";
import { ministryDateKey } from "@/features/ministryYear/types";

export interface EditableSoul {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  gender?: string | null;
  status?: string | null;
  notes?: string | null;
  extraFields?: { label: string; value: string }[];
  date?: unknown;
  evangelizedAt?: unknown;
}

export function SoulEditor({ soul, onClose }: { soul: EditableSoul; onClose: () => void }) {
  const [values, setValues] = useState<SoulEditValues>(() => ({
    name: soul.name || "", phone: soul.phone || "", address: soul.address || "",
    gender: soul.gender || "", status: soul.status || "", notes: soul.notes || "",
    date: ministryDateKey(soul.date || soul.evangelizedAt),
    extraFields: (soul.extraFields || []).map(f => ({ ...f })),
  }));
  const mutation = useUpdateSoul();
  const [error, setError] = useState("");
  const update = (field: keyof Omit<SoulEditValues, "extraFields">, value: string) =>
    setValues(old => ({ ...old, [field]: value }));

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = validateSoulEdit(values);
    if (!data) { setError("Check the name, date and field values."); return; }
    setError("");
    try {
      await mutation.mutateAsync({ soulId: soul.id, data });
      toast.success("Evangelism record updated.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save this record.");
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !mutation.isPending) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Edit evangelism record</DialogTitle></DialogHeader>
      <form onSubmit={save} className="space-y-4">
        {(["name", "phone", "address", "date"] as const).map(field => <div key={field} className="space-y-1">
          <Label htmlFor={"edit-" + field}>{{ name: "Name", phone: "Phone", address: "Address", date: "Date reached" }[field]}</Label>
          <Input id={"edit-" + field} type={field === "date" ? "date" : field === "phone" ? "tel" : "text"}
            required={field === "name" || field === "date"} value={values[field]} onChange={e => update(field, e.target.value)} />
        </div>)}
        {(["gender", "status"] as const).map(field => <div key={field} className="space-y-1">
          <Label htmlFor={"edit-" + field}>{field === "gender" ? "Gender" : "Status"}</Label>
          <select id={"edit-" + field} className="w-full rounded-md border bg-background p-2 text-sm" value={values[field]} onChange={e => update(field, e.target.value)}>
            <option value="">Unspecified</option>
            {(field === "gender" ? ["male", "female"] : ["saved", "filled", "saved and filled"]).map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>)}
        <div className="space-y-1">
          <Label htmlFor="edit-notes">Notes</Label>
          <Textarea id="edit-notes" value={values.notes} onChange={e => update("notes", e.target.value)} />
        </div>
        {values.extraFields.map((field, i) => <div key={i} className="space-y-1">
          <Label htmlFor={"edit-extra-" + i}>{field.label}</Label>
          <Input id={"edit-extra-" + i} value={field.value} onChange={e => setValues(old => ({
            ...old, extraFields: old.extraFields.map((f, index) => index === i ? { ...f, value: e.target.value } : f),
          }))} />
        </div>)}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Saving..." : "Save changes"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
