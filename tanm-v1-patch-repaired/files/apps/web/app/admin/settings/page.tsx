"use client";

import { useState } from "react";
import { Alert, Button, Card, Spinner, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const KEYS: { key: string; label: string; hint: string; example: string }[] = [
  { key: "navigation", label: "Main navigation", hint: "List of {label, href}.", example: '[{"label":"About","href":"/about"}]' },
  { key: "footer", label: "Footer", hint: "Footer text.", example: '{"text":"Raising a generation on fire for God."}' },
  { key: "contact_info", label: "Contact details", hint: "Shown in the footer.", example: '{"email":"","phone":"","address":""}' },
  { key: "giving_info", label: "Bank transfer details", hint: "Shown on the Give page. Only publish accounts TANM owns.", example: '{"bankName":"","accountName":"","accountNumber":"","instructions":""}' },
  { key: "social_links", label: "Social links", hint: "Optional.", example: '{"instagram":"","youtube":""}' },
];

function Editor({ k, initial }: { k: (typeof KEYS)[number]; initial: unknown }) {
  const [text, setText] = useState(initial === undefined || initial === null ? k.example : JSON.stringify(initial, null, 2));
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const save = async () => {
    try {
      await api(`/admin/settings/${k.key}`, { method: "PUT", body: { value: JSON.parse(text) } });
      setMsg({ kind: "success", text: "Saved." });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof SyntaxError ? "That is not valid JSON." : e instanceof ApiError ? e.message : "Could not save" });
    }
  };
  return (
    <Card className="space-y-3">
      <div><h2 className="font-semibold">{k.label}</h2><p className="text-xs text-muted">{k.hint}</p></div>
      <Textarea label="Value (JSON)" rows={6} className="font-mono" value={text} onChange={(e) => setText(e.target.value)} />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button variant="secondary" onClick={save}>Save</Button>
    </Card>
  );
}

export default function AdminSettings() {
  const { data, loading, error } = useApi<{ key: string; value: unknown }[]>("/admin/settings");
  if (loading) return <Spinner />;
  if (error) return <Alert kind="error">{error}</Alert>;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Site settings</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        {KEYS.map((k) => <Editor key={k.key} k={k} initial={data?.find((d) => d.key === k.key)?.value} />)}
      </div>
    </div>
  );
}
