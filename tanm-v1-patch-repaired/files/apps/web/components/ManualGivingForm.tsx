"use client";

import { useState } from "react";
import { api, ApiError, uploadFile } from "@/lib/api";
import { Alert, Button, Input, Select, Textarea } from "./ui";

export interface ManualRecord {
  id?: string; amount: string; givenOn: string; purpose: string; method: string; reference: string | null; notes: string | null;
}

const PURPOSES = ["GENERAL", "PARTNERSHIP", "PROJECT", "OTHER"] as const;

/** Records an offline gift (bank transfer / cash). It stays UNVERIFIED until a finance reviewer verifies it. */
export function ManualGivingForm({ existing, onDone }: { existing?: ManualRecord; onDone: () => void }) {
  const [f, setF] = useState({
    amount: existing?.amount ?? "", givenOn: (existing?.givenOn ?? new Date().toISOString()).slice(0, 10),
    purpose: existing?.purpose ?? "GENERAL", method: existing?.method ?? "BANK_TRANSFER",
    reference: existing?.reference ?? "", notes: existing?.notes ?? "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      const proofAssetId = file ? (await uploadFile("/uploads/giving-proof", file)).id : undefined;
      const body = {
        amount: Number(f.amount), givenOn: f.givenOn, purpose: f.purpose, method: f.method,
        reference: f.reference || undefined, notes: f.notes || undefined, proofAssetId,
      };
      if (existing?.id) await api(`/giving/manual/${existing.id}`, { method: "PATCH", body });
      else await api("/giving/manual", { body });
      onDone();
    } catch (err) {
      setErrors(err instanceof ApiError ? (err.details ?? [err.message]) : ["Something went wrong"]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Amount (NGN)" type="number" min={100} step="0.01" required value={f.amount} onChange={set("amount")} />
        <Input label="Date given" type="date" required max={new Date().toISOString().slice(0, 10)} value={f.givenOn} onChange={set("givenOn")} />
        <Select label="Method" value={f.method} onChange={set("method")}>
          <option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="OTHER">Other</option>
        </Select>
        <Select label="Purpose" value={f.purpose} onChange={set("purpose")}>
          {PURPOSES.map((p) => <option key={p} value={p}>{p === "GENERAL" ? "General giving" : p === "PARTNERSHIP" ? "Partnership giving" : p === "PROJECT" ? "A project" : "Other"}</option>)}
        </Select>
      </div>
      <Input label="Bank reference / teller number (optional)" maxLength={120} value={f.reference} onChange={set("reference")} />
      <div>
        <label className="block text-sm font-medium">Proof of giving (optional)</label>
        <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" />
        <p className="mt-1 text-xs text-muted">Image or PDF, up to 5 MB. Only you and authorised finance staff can see it.</p>
      </div>
      <Textarea label="Notes (optional)" rows={2} maxLength={1000} value={f.notes} onChange={set("notes")} />
      {errors.length > 0 && <Alert kind="error">{errors.map((m) => <div key={m}>{m}</div>)}</Alert>}
      <Button disabled={busy}>{busy ? "Saving..." : existing?.id ? "Resubmit for verification" : "Submit for verification"}</Button>
    </form>
  );
}
