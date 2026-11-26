"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { titleCase } from "@/lib/format";
import { Badge } from "./ui";

interface Res { id: string; slug: string; title: string; type: string; summary: string | null; access: string }

/** Resources beyond PUBLIC (members, partners, staff) load only after sign-in and only if the API says the viewer may see them. */
export function MemberResources({ q, type }: { q?: string; type?: string }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Res[]>([]);
  useEffect(() => {
    if (!user) return;
    const qs = new URLSearchParams({ pageSize: "50" });
    if (q) qs.set("q", q);
    if (type) qs.set("type", type);
    api<{ items: Res[] }>(`/content/resources?${qs}`)
      .then((r) => setItems(r.items.filter((i) => i.access !== "PUBLIC")))
      .catch(() => setItems([]));
  }, [user, q, type]);

  if (!user) {
    return <p className="mt-8 text-sm text-muted"><Link className="font-semibold text-brand underline" href="/login?next=/resources">Sign in</Link> to see resources for members and partners.</p>;
  }
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-bold">For you</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((r) => (
          <Link key={r.id} href={`/resources/${r.slug}`} className="rounded-xl border border-line bg-card p-5 shadow-sm hover:border-brand">
            <div className="mb-2 flex gap-2"><Badge tone="blue">{titleCase(r.type)}</Badge><Badge tone="amber">{titleCase(r.access)}</Badge></div>
            <h3 className="font-semibold">{r.title}</h3>
            {r.summary && <p className="mt-2 text-sm text-muted">{r.summary}</p>}
          </Link>
        ))}
      </div>
    </section>
  );
}
