"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Button, Card, Container, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface Opt { id: string; name?: string; title?: string }
interface GivingInfo { bankName?: string; accountName?: string; accountNumber?: string; instructions?: string }
const PURPOSES = [
  ["GENERAL", "General giving"], ["PARTNERSHIP", "Partnership giving"], ["MINISTRY", "A specific ministry"], ["EVENT", "A specific event"], ["CAMPAIGN", "A campaign"], ["PROJECT", "A project"], ["OTHER", "Other"],
];
const PRESETS = [2000, 5000, 10000, 25000];

export default function GivePage() {
  const { user, isPartner } = useAuth();
  const [amount, setAmount] = useState("5000");
  const [purpose, setPurpose] = useState("GENERAL");
  const [refId, setRefId] = useState("");
  const [options, setOptions] = useState<Opt[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<GivingInfo | null>(null);

  useEffect(() => {
    fetch("/backend/site/settings/giving_info").then((r) => r.json()).then((b) => setInfo(b.value)).catch(() => undefined);
  }, []);

  useEffect(() => {
    setRefId("");
    setOptions([]);
    const entity = ({ MINISTRY: "ministries", EVENT: "events", CAMPAIGN: "campaigns" } as Record<string, string | undefined>)[purpose];
    if (!entity) return;
    api<{ items: Opt[] }>(`/content/${entity}?pageSize=50`, { noAuth: true }).then((r) => setOptions(r.items)).catch(() => undefined);
  }, [purpose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api<{ authorizationUrl: string }>("/giving/intents", {
        body: { amount: Number(amount), purpose, purposeRefId: refId || undefined, donorEmail: user ? undefined : email, donorName: user ? undefined : name || undefined, note: note || undefined },
      });
      window.location.href = res.authorizationUrl; // hosted payment page; we never see card details
    } catch (err) {
      setError(err instanceof ApiError ? (err.details ?? [err.message]).join(". ") : "Could not start payment");
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Give" subtitle="Your generosity fuels the work of TANM." />
      <Container className="grid gap-8 py-10 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="mb-4 text-lg font-semibold">Give online</h2>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-medium">Amount (NGN)</p>
              <div className="mb-2 flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button type="button" key={p} onClick={() => setAmount(String(p))} className={`rounded-lg border px-3 py-1.5 text-sm ${amount === String(p) ? "border-brand bg-soft font-semibold" : "border-line"}`}>
                    {p.toLocaleString()}
                  </button>
                ))}
              </div>
              <Input label="Custom amount" aria-label="Amount in naira" type="number" min={100} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <Select label="I want to give toward" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {PURPOSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            {["MINISTRY", "EVENT", "CAMPAIGN"].includes(purpose) && (
              <Select label="Choose one" required value={refId} onChange={(e) => setRefId(e.target.value)}>
                <option value="">Select...</option>
                {options.map((o) => <option key={o.id} value={o.id}>{o.name ?? o.title}</option>)}
              </Select>
            )}
            {!user && (
              <>
                <Input label="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                <Input label="Email for your receipt" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </>
            )}
            <Textarea label="Note (optional)" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            {error && <Alert kind="error">{error}</Alert>}
            <Button disabled={busy} className="w-full">{busy ? "Redirecting to secure payment..." : "Continue to secure payment"}</Button>
            <p className="text-xs text-muted">Payments are processed by our payment provider. TANM never sees or stores your card details. You do not need an account to give, and giving does not make you a partner.</p>
          </form>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-2 font-semibold">Give by bank transfer</h2>
            {info?.accountNumber ? (
              <dl className="space-y-1 text-sm">
                {info.bankName && <div><dt className="inline font-medium">Bank: </dt><dd className="inline text-muted">{info.bankName}</dd></div>}
                {info.accountName && <div><dt className="inline font-medium">Account name: </dt><dd className="inline text-muted">{info.accountName}</dd></div>}
                <div><dt className="inline font-medium">Account number: </dt><dd className="inline font-mono text-muted">{info.accountNumber}</dd></div>
                {info.instructions && <p className="pt-2 text-muted">{info.instructions}</p>}
              </dl>
            ) : <p className="text-sm text-muted">Bank details will be published here by the TANM team.</p>}
            {isPartner ? (
              <p className="mt-3 text-sm text-muted">
                After a transfer, <Link className="font-semibold text-brand underline" href="/give/record">record your gift</Link> so our finance team can verify it and issue your receipt.
                Recorded gifts stay <em>unverified</em> until reviewed.
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted">
                TANM partners can record bank-transfer and cash gifts in the partner portal for verification and receipting.
                Everyone else is welcome to give online above. <Link className="font-semibold text-brand underline" href="/partnership">About partnership</Link>
              </p>
            )}
          </Card>
        </div>
      </Container>
    </>
  );
}
