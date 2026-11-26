"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { Alert, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

interface NavEntry { label: string; href: string; any: string[] }

const NAV: NavEntry[] = [
  { label: "Dashboard", href: "/admin", any: ["*"] },
  { label: "Partnership", href: "/admin/partnership", any: ["partnership.view_applications"] },
  { label: "Giving", href: "/admin/giving", any: ["finance.view_giving", "finance.view_transactions"] },
  { label: "Reports", href: "/admin/reports", any: ["finance.view_reports", "reports.view"] },
  { label: "Events", href: "/admin/content/events", any: ["events.manage"] },
  { label: "Ministries", href: "/admin/content/ministries", any: ["content.manage"] },
  { label: "Media", href: "/admin/content/media", any: ["content.manage"] },
  { label: "Resources", href: "/admin/content/resources", any: ["content.manage"] },
  { label: "Series", href: "/admin/content/series", any: ["content.manage"] },
  { label: "Campaigns", href: "/admin/content/campaigns", any: ["campaigns.manage"] },
  { label: "Testimonies", href: "/admin/content/testimonies", any: ["content.manage"] },
  { label: "Pages", href: "/admin/content/pages", any: ["content.manage"] },
  { label: "Home sections", href: "/admin/content/sections", any: ["content.manage"] },
  { label: "FAQs", href: "/admin/content/faqs", any: ["content.manage"] },
  { label: "Leadership", href: "/admin/content/leadership", any: ["content.manage"] },
  { label: "Announcements", href: "/admin/content/announcements", any: ["communications.manage"] },
  { label: "Notifications", href: "/admin/notifications", any: ["communications.manage", "partnership.manage_partners"] },
  { label: "Contact messages", href: "/admin/contact", any: ["communications.manage"] },
  { label: "Users & roles", href: "/admin/users", any: ["users.view"] },
  { label: "Audit log", href: "/admin/audit", any: ["audit.view"] },
  { label: "Settings", href: "/admin/settings", any: ["settings.manage"] },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading, isStaff, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  if (loading || !user) return <div className="p-8"><Spinner /></div>;
  if (!isStaff) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <Alert kind="warning">Your account does not have access to the administration portal. <Link className="font-semibold underline" href="/">Return to the site</Link></Alert>
      </div>
    );
  }
  const items = NAV.filter((n) => n.any.includes("*") || n.any.some((p) => can(p)));
  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-1 text-sm">
      {items.map((n) => {
        const active = n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={`rounded-lg px-3 py-2 ${active ? "bg-brand-solid font-semibold text-white" : "hover:bg-soft"}`}>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="hidden w-60 shrink-0 border-r border-line bg-card p-4 lg:block">
        <Link href="/" className="mb-6 block" aria-label="TANM home"><BrandLogo showName={false} /> <span className="ml-1 text-sm font-semibold text-muted">Admin</span></Link>
        {nav}
      </aside>
      <div className="flex items-center justify-between border-b border-line bg-card px-4 py-3 lg:hidden">
        <Link href="/" className="font-extrabold"><span className="text-brand">TANM</span> Admin</Link>
        <button className="rounded-lg border border-line px-3 py-1.5 text-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Menu</button>
      </div>
      {open && <div className="border-b border-line bg-card p-4 lg:hidden">{nav}</div>}
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-end gap-4 border-b border-line px-6 py-3 text-sm">
          <span className="text-muted">{user.email} | {user.roles.join(", ") || "No role"}</span>
          <Link href="/" className="hover:text-brand">View site</Link>
          <button className="text-muted hover:text-brand" onClick={async () => { await logout(); router.push("/"); }}>Sign out</button>
        </header>
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
