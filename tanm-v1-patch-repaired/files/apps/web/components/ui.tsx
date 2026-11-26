import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="page-heading border-b border-line bg-soft">
      <Container className="flex flex-wrap items-end justify-between gap-4 py-12 sm:py-14">
        <div>
          <p className="page-heading-kicker text-xs font-bold uppercase">TEENS AFLAME NETWORK MINISTRY</p>
          <h1 className="home-display-title mt-3 text-4xl font-bold tracking-tight text-accent sm:text-5xl">{title}</h1>
          {subtitle && <p className="mt-3 max-w-2xl text-base leading-7 text-muted">{subtitle}</p>}
        </div>
        {children}
      </Container>
    </div>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "highlight";
const variants: Record<Variant, string> = {
  primary: "bg-brand-solid text-white hover:bg-brand-solid-dark",
  secondary: "border border-line bg-card text-foreground hover:bg-soft", // explicit text colour: it must stay readable inside white-text sections such as the hero
  ghost: "hover:bg-soft",
  danger: "bg-red-700 text-white hover:bg-red-800",
  highlight: "bg-highlight text-highlight-ink hover:brightness-95",
};
const base = "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...p} className={cx(base, variants[variant], className)} />;
}

export function LinkButton({ href, variant = "primary", children, className }: { href: string; variant?: Variant; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx(base, variants[variant], className)}>
      {children}
    </Link>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl border border-line bg-card p-6 shadow-sm", className)}>{children}</div>;
}

export function Alert({ kind = "info", children }: { kind?: "info" | "error" | "success" | "warning"; children: ReactNode }) {
  const styles = {
    info: "border-blue-200 bg-blue-50 text-blue-900",
    error: "border-red-200 bg-red-50 text-red-900",
    success: "border-green-200 bg-green-50 text-green-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
  };
  return (
    <div role={kind === "error" ? "alert" : "status"} className={cx("rounded-lg border px-4 py-3 text-sm", styles[kind])}>
      {children}
    </div>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "green" | "amber" | "red" | "blue" }) {
  const tones = {
    gray: "bg-gray-100 text-gray-700",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    blue: "bg-blue-100 text-blue-800",
  };
  return <span className={cx("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export const statusTone = (s: string): "gray" | "green" | "amber" | "red" | "blue" =>
  (({
    PUBLISHED: "green", VERIFIED: "green", ACTIVE: "green", APPROVED: "green", SUCCESS: "green", ATTENDED: "green", REGISTRATION_OPEN: "green", COMPLETED: "blue",
    PENDING_VERIFICATION: "amber", IN_REVIEW: "amber", SUBMITTED: "amber", UNDER_REVIEW: "amber", PENDING: "amber", CORRECTION_REQUESTED: "amber", REQUIRES_INFORMATION: "amber", NEW: "amber",
    REJECTED: "red", DECLINED: "red", FAILED: "red", FLAGGED: "red", SUSPENDED: "red", CANCELLED: "red",
  }) as Record<string, "green" | "amber" | "red" | "blue">)[s] ?? "gray";

export function Spinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-8 text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-brand" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

function FieldShell({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
const inputCls = "w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm placeholder:text-muted/70";

export function Input({ label, hint, error, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <input {...p} className={cx(inputCls, p.className)} />
    </FieldShell>
  );
}
export function Textarea({ label, hint, error, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string }) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <textarea rows={4} {...p} className={cx(inputCls, p.className)} />
    </FieldShell>
  );
}
export function Select({ label, hint, error, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; error?: string }) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <select {...p} className={cx(inputCls, p.className)}>
        {children}
      </select>
    </FieldShell>
  );
}

export function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted">
        Page {page} of {pages} ({total} total)
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}
export const Th = ({ children }: { children?: ReactNode }) => <th className="border-b border-line bg-soft px-3 py-2 font-semibold">{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cx("border-b border-line px-3 py-2 align-top", className)}>{children}</td>;
