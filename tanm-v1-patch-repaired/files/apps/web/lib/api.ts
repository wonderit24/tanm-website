// Browser API client. The access token lives in memory only (never localStorage);
// the long-lived refresh token is an httpOnly cookie managed by the API.
const BASE = "/backend";
// File uploads go straight to the API (large bodies do not belong in the Next.js rewrite proxy).
export const DIRECT_API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;

export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const getAccessToken = () => accessToken;

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: string[]) {
    super(message);
  }
}

async function readError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  let details: string[] | undefined;
  try {
    const body = await res.json();
    if (Array.isArray(body.message)) {
      details = body.message;
      message = body.message.join(". ");
    } else if (typeof body.message === "string") message = body.message;
  } catch {
    /* non-JSON error body */
  }
  return new ApiError(res.status, message, details);
}

/** Exchanges the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<string | null> {
  if (!refreshing) {
    refreshing = (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "same-origin" });
          if (res.ok) {
            const body = (await res.json()) as { accessToken: string };
            accessToken = body.accessToken;
            return accessToken;
          }
        } catch {
          /* network error: fall through to retry */
        }
        // another tab may have just rotated the cookie; give it a moment and try once more
        if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
      }
      accessToken = null;
      return null;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

interface Options {
  method?: string;
  body?: unknown;
  form?: FormData;
  noAuth?: boolean;
}

async function send(path: string, opts: Options): Promise<Response> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken && !opts.noAuth) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(`${BASE}${path}`, {
    method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
    headers,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
    cache: "no-store",
  });
}

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  let res = await send(path, opts);
  if (res.status === 401 && !opts.noAuth && !path.startsWith("/auth/")) {
    const token = await refreshSession();
    if (token) res = await send(path, opts);
  }
  if (!res.ok) throw await readError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Authenticated binary download (private files, CSV exports). */
export async function apiBlob(path: string): Promise<Blob> {
  let res = await send(path, {});
  if (res.status === 401) {
    const token = await refreshSession();
    if (token) res = await send(path, {});
  }
  if (!res.ok) throw await readError(res);
  return res.blob();
}

export async function downloadFile(path: string, filename: string) {
  const blob = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function openBlob(path: string) {
  const blob = await apiBlob(path);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface UploadedAsset { id: string; originalName: string; mimeType: string; kind: string; sizeBytes: number; visibility: string }

export async function uploadFile(path: "/admin/uploads" | "/uploads/giving-proof", file: File, visibility?: "PUBLIC" | "PRIVATE"): Promise<UploadedAsset> {
  const form = new FormData();
  form.append("file", file);
  if (visibility) form.append("visibility", visibility);
  const doUpload = () =>
    fetch(`${DIRECT_API}${path}`, { method: "POST", headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, body: form });
  let res = await doUpload();
  if (res.status === 401 && (await refreshSession())) res = await doUpload();
  if (!res.ok) throw await readError(res);
  return res.json();
}
