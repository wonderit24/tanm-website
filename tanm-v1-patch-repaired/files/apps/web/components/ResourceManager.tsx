"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, uploadFile } from "@/lib/api";
import { CONTENT_TRANSITIONS, EVENT_TRANSITIONS_UI, type EntitySpec, type FieldSpec } from "@/lib/admin-schemas";
import { fmtDateTime, titleCase } from "@/lib/format";
import { Alert, Badge, Button, Input, Pager, Select, Spinner, Table, Td, Textarea, Th, statusTone } from "./ui";

type Row = Record<string, unknown> & { id: string; status?: string };
interface Page { items: Row[]; total: number; page: number; pageSize: number }

const toLocalInput = (v: unknown) => {
  if (!v) return "";
  const d = new Date(String(v));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function initialValues(spec: EntitySpec, row?: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of spec.fields) {
    const v = row?.[f.name];
    if (f.type === "checkbox") out[f.name] = row ? Boolean(v) : f.name === "isActive" || f.name === "isVisible";
    else if (f.type === "datetime") out[f.name] = toLocalInput(v);
    else if (f.type === "json") out[f.name] = v ? JSON.stringify(v, null, 2) : "";
    else out[f.name] = v ?? "";
  }
  return out;
}

function buildBody(spec: EntitySpec, values: Record<string, unknown>) {
  const body: Record<string, unknown> = {};
  for (const f of spec.fields) {
    const v = values[f.name];
    if (f.type === "checkbox") body[f.name] = Boolean(v);
    else if (f.type === "number") body[f.name] = v === "" || v === null ? null : Number(v);
    else if (f.type === "datetime") body[f.name] = v ? new Date(String(v)).toISOString() : null;
    else if (f.type === "json") body[f.name] = v ? JSON.parse(String(v)) : null;
    else body[f.name] = v === "" ? null : v;
  }
  return body;
}

function RefSelect({ field, value, onChange }: { field: FieldSpec; value: string; onChange: (v: string) => void }) {
  const [opts, setOpts] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    api<{ items: Row[] }>(`/content/${field.refEntity}?pageSize=50`, { noAuth: true })
      .then((r) => setOpts(r.items.map((i) => ({ id: i.id, label: String(i.name ?? i.title) }))))
      .catch(() => undefined);
  }, [field.refEntity]);
  return (
    <Select label={field.label} value={value} onChange={(e) => onChange(e.target.value)} hint="Only published items can be linked.">
      <option value="">None</option>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </Select>
  );
}

function AssetField({ field, value, onChange }: { field: FieldSpec; value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState<string>("");
  const [err, setErr] = useState("");
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const asset = await uploadFile("/admin/uploads", file, field.assetVisibility);
      onChange(asset.id);
      setName(asset.originalName);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="text-sm">
      <span className="mb-1 block font-medium">{field.label}</span>
      <input type="file" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
      {busy && <span className="ml-2 text-muted">Uploading...</span>}
      {value && <p className="mt-1 text-xs text-muted">Attached: {name || value} <button type="button" className="underline" onClick={() => onChange("")}>remove</button></p>}
      {field.hint && <p className="mt-1 text-xs text-muted">{field.hint}</p>}
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}

function Form({ spec, row, onSaved, onCancel }: { spec: EntitySpec; row?: Row; onSaved: () => void; onCancel: () => void }) {
  const [values, setValues] = useState(() => initialValues(spec, row));
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (name: string, v: unknown) => setValues((s) => ({ ...s, [name]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      const body = buildBody(spec, values);
      if (row) await api(`/admin/content/${spec.key}/${row.id}`, { method: "PATCH", body });
      else await api(`/admin/content/${spec.key}`, { body });
      onSaved();
    } catch (err) {
      setErrors(err instanceof SyntaxError ? ["The JSON field is not valid JSON"] : err instanceof ApiError ? (err.details ?? [err.message]) : ["Something went wrong"]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-xl border border-line bg-card p-5">
      <h2 className="text-lg font-semibold">{row ? `Edit ${spec.singular}` : `New ${spec.singular}`}</h2>
      {spec.intro && <Alert>{spec.intro}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        {spec.fields.map((f) => {
          const v = values[f.name];
          const wide = f.type === "textarea" || f.type === "json" ? "md:col-span-2" : "";
          return (
            <div key={f.name} className={wide}>
              {f.type === "text" && <Input label={f.label} required={f.required} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
              {f.type === "url" && <Input label={f.label} type="url" value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
              {f.type === "number" && <Input label={f.label} type="number" value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
              {f.type === "datetime" && <Input label={f.label} type="datetime-local" required={f.required} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
              {(f.type === "textarea" || f.type === "json") && <Textarea label={f.label} rows={f.type === "json" ? 4 : 7} required={f.required} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} className={f.type === "json" ? "font-mono" : ""} />}
              {f.type === "select" && (
                <Select label={f.label} required={f.required} value={String(v ?? "")} hint={f.hint} onChange={(e) => set(f.name, e.target.value)}>
                  <option value="">{f.required ? "Select..." : "Default"}</option>
                  {f.options?.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
                </Select>
              )}
              {f.type === "checkbox" && (
                <label className="flex items-start gap-2 pt-6 text-sm">
                  <input type="checkbox" className="mt-1" checked={Boolean(v)} onChange={(e) => set(f.name, e.target.checked)} />
                  <span>{f.label}{f.hint && <span className="block text-xs text-muted">{f.hint}</span>}</span>
                </label>
              )}
              {f.type === "ref" && <RefSelect field={f} value={String(v ?? "")} onChange={(x) => set(f.name, x)} />}
              {f.type === "asset" && <AssetField field={f} value={String(v ?? "")} onChange={(x) => set(f.name, x)} />}
            </div>
          );
        })}
      </div>
      {errors.length > 0 && <Alert kind="error">{errors.map((m) => <div key={m}>{m}</div>)}</Alert>}
      <div className="flex gap-3">
        <Button disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function ResourceManager({ spec }: { spec: EntitySpec }) {
  const [data, setData] = useState<Page | null>(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (q) qs.set("q", q);
      if (status) qs.set("status", status);
      setData(await api<Page>(`/admin/content/${spec.key}?${qs}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load");
    } finally {
      setLoading(false);
    }
  }, [spec.key, page, q, status]);

  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setNotice(null);
    setError(null);
    try {
      await fn();
      setNotice(ok);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed");
    }
  };

  if (editing) {
    return <Form spec={spec} row={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice("Saved."); void load(); }} />;
  }

  const transitions = spec.workflow === "event" ? EVENT_TRANSITIONS_UI : CONTENT_TRANSITIONS;
  const cell = (r: Row, key: string) => {
    const v = r[key];
    if (key === "status") return <Badge tone={statusTone(String(v))}>{titleCase(String(v))}</Badge>;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (/At$|On$/.test(key)) return fmtDateTime(v as string);
    return v === null || v === undefined ? "" : String(v);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(1); void load(); }}>
          <Input label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          {spec.workflow !== "none" && (
            <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {Object.keys(transitions).map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
            </Select>
          )}
          <Button variant="secondary">Filter</Button>
        </form>
        <Button onClick={() => setEditing("new")}>New {spec.singular}</Button>
      </div>
      {notice && <Alert kind="success">{notice}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      {loading ? <Spinner /> : data?.items.length ? (
        <>
          <Table>
            <thead><tr>{spec.columns.map((c) => <Th key={c.key}>{c.label}</Th>)}<Th>Actions</Th></tr></thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id}>
                  {spec.columns.map((c) => <Td key={c.key}>{cell(r, c.key)}</Td>)}
                  <Td>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button className="font-semibold text-brand underline" onClick={() => setEditing(r)}>Edit</button>
                      {spec.key === "events" && <Link className="font-semibold text-brand underline" href={`/admin/events/${r.id}`}>Registrations</Link>}
                      {spec.workflow !== "none" && (transitions[String(r.status)] ?? []).map(([to, label]) => (
                        <button key={to} className="underline" onClick={() => act(() => api(`/admin/content/${spec.key}/${r.id}/status`, { body: { status: to } }), `${label}: done.`)}>{label}</button>
                      ))}
                      {(spec.workflow === "none" ? ["faqs", "leadership", "sections"].includes(spec.key) : r.status === "DRAFT") && (
                        <button className="text-red-600 underline" onClick={() => { if (confirm("Delete this item permanently?")) void act(() => api(`/admin/content/${spec.key}/${r.id}`, { method: "DELETE" }), "Deleted."); }}>Delete</button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </>
      ) : <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">Nothing here yet.</p>}
    </div>
  );
}
