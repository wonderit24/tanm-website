"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, openBlob } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Body } from "./Body";
import { Alert, Button, Spinner } from "./ui";

interface Res {
  slug: string; title: string; type: string; summary: string | null; body: string | null; access: string; locked?: boolean;
  fileAsset: { id: string; originalName: string; mimeType: string } | null;
}

/** Loads the resource as the signed-in user so members-only and partner-only content unlocks correctly. */
export function ResourceView({ slug, initial }: { slug: string; initial: Res }) {
  const { user, loading } = useAuth();
  const [res, setRes] = useState<Res>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    api<Res>(`/content/resources/${encodeURIComponent(slug)}`).then(setRes).catch(() => undefined);
  }, [user, slug]);

  if (loading) return <Spinner />;
  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await openBlob(`/resources/${encodeURIComponent(slug)}/file`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Download failed");
    } finally {
      setBusy(false);
    }
  };

  if (res.locked) {
    return (
      <div className="space-y-4">
        <Alert kind="warning">
          {res.access === "PARTNERS" ? "This resource is for TANM partners. " : res.access === "STAFF" ? "This resource is for TANM staff. " : "This resource is for signed-in members. "}
          {!user && (<><Link className="font-semibold underline" href={`/login?next=/resources/${slug}`}>Sign in</Link> to continue.</>)}
          {user && res.access === "PARTNERS" && <Link className="font-semibold underline" href="/partnership">Learn about partnership.</Link>}
        </Alert>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {res.summary && <p className="text-lg text-muted">{res.summary}</p>}
      <Body text={res.body} />
      {res.fileAsset && (
        <div>
          <Button onClick={download} disabled={busy}>{busy ? "Preparing..." : `Download ${res.fileAsset.originalName}`}</Button>
        </div>
      )}
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  );
}
