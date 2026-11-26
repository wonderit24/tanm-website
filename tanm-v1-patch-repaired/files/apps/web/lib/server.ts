// Server-side data helpers (used from Server Components only).
const API_URL = process.env.API_URL ?? "http://localhost:4000/api/v1";

export async function sget<T>(path: string, token?: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // API unreachable: pages render their empty states instead of crashing
  }
}

export async function getSetting<T>(key: string): Promise<T | null> {
  const res = await sget<{ value: T | null }>(`/site/settings/${key}`);
  return res?.value ?? null;
}

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export const assetUrl = (id?: string | null) => (id ? `/backend/assets/${id}` : null);

export function toQuery(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}
