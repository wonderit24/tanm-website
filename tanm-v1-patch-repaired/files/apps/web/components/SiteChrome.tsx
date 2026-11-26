"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { BrandLogo } from "./BrandLogo";
import { Container } from "./ui";

interface NavItem { label: string; href: string }
const DEFAULT_NAV: NavItem[] = [
  { label: "About", href: "/about" },
  { label: "Ministries", href: "/ministries" },
  { label: "Events", href: "/events" },
  { label: "Media", href: "/media" },
  { label: "Resources", href: "/resources" },
  { label: "Partnership", href: "/partnership" },
  { label: "Stories", href: "/testimonies" },
  { label: "Campaigns", href: "/campaigns" },
  { label: "Contact", href: "/contact" },
];

const ROUTE_LABELS: Record<string, string> = {
  about: "About",
  account: "My account",
  campaigns: "Campaigns",
  contact: "Contact",
  events: "Events",
  give: "Giving",
  login: "Sign in",
  media: "Media",
  ministries: "Ministries",
  p: "Pages",
  partner: "Partner area",
  partnership: "Partnership",
  receipts: "Receipts",
  register: "Join TANM",
  resources: "Resources",
  search: "Search",
  series: "Series",
  testimonies: "Stories",
};

const isCurrentRoute = (pathname: string, href: string) =>
  pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

export function SiteChrome({
  children, navigation, footerText, contact,
}: {
  children: ReactNode;
  navigation?: NavItem[];
  footerText?: string;
  contact?: { email?: string; phone?: string; address?: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, isStaff, isPartner } = useAuth();
  const [open, setOpen] = useState(false);

  // The admin portal has its own shell.
  if (pathname.startsWith("/admin")) return <>{children}</>;

  const nav = navigation?.length ? navigation.filter((n) => n.href !== "/give") : DEFAULT_NAV;
  const primaryNav = nav.slice(0, 4);
  const moreNav = nav.slice(4);
  const showHomeLink = !nav.some((n) => n.href === "/");
  const hasContact = nav.some((n) => n.href === "/contact");
  const segments = pathname.split("/").filter(Boolean);
  const breadcrumbs = segments.map((segment, index) => ({
    label: ROUTE_LABELS[segment] ?? segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    href: `/${segments.slice(0, index + 1).join("/")}`,
  }));
  const navClass = (href: string) => isCurrentRoute(pathname, href) ? "nav-item nav-item-active" : "nav-item";

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-brand-solid focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-background/95 backdrop-blur">
        <Container className="flex items-center justify-between gap-4 py-3.5">
          <Link href="/" aria-label="TANM home"><BrandLogo /></Link>
          <nav aria-label="Main" className="hidden items-center gap-1 text-sm font-medium xl:flex">
            {showHomeLink && <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={navClass("/")}>Home</Link>}
            {primaryNav.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isCurrentRoute(pathname, n.href) ? "page" : undefined} className={navClass(n.href)}>{n.label}</Link>
            ))}
            {moreNav.length > 0 && (
              <details className="nav-more">
                <summary className={moreNav.some((n) => isCurrentRoute(pathname, n.href)) ? "nav-item nav-item-active" : "nav-item"}>More</summary>
                <div className="nav-more-panel" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) event.currentTarget.closest("details")?.removeAttribute("open"); }}>
                  {moreNav.map((n) => <Link key={n.href} href={n.href} aria-current={isCurrentRoute(pathname, n.href) ? "page" : undefined} className={navClass(n.href)}>{n.label}</Link>)}
                  {!hasContact && <Link href="/contact" className={navClass("/contact")}>Contact</Link>}
                </div>
              </details>
            )}
          </nav>
          <div className="hidden items-center gap-3 text-sm lg:flex">
            <Link href="/search" className="hover:text-brand">Search</Link>
            <Link href="/give" className="rounded-full bg-brand-solid px-4 py-2 font-semibold text-white transition hover:bg-brand-solid-dark">Give</Link>
            {loading ? null : user ? (
              <>
                {isPartner && <Link href="/partner" className="hover:text-brand">Partner</Link>}
                {isStaff && <Link href="/admin" className="hover:text-brand">Admin</Link>}
                <Link href="/account" className="hover:text-brand">Account</Link>
                <button onClick={async () => { await logout(); router.push("/"); }} className="text-muted hover:text-brand">Sign out</button>
              </>
            ) : (
              <>
                <Link href="/login" className="hover:text-brand">Sign in</Link>
                <Link href="/register" className="rounded-full border border-line px-4 py-2 font-semibold hover:bg-soft">Join</Link>
              </>
            )}
          </div>
          <button className="menu-toggle rounded-full border border-line px-4 py-2 text-sm font-semibold xl:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close site menu" : "Open site menu"} onClick={() => setOpen((v) => !v)}>
            {open ? "Close" : "Menu"}
          </button>
        </Container>
        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="mobile-nav border-t border-line bg-background xl:hidden" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setOpen(false); }}>
            <Container className="py-5 text-sm font-medium">
              <p className="nav-group-label">Explore TANM</p>
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {showHomeLink && <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={navClass("/")}>Home</Link>}
              {nav.map((n) => (
                <Link key={n.href} href={n.href} aria-current={isCurrentRoute(pathname, n.href) ? "page" : undefined} className={navClass(n.href)}>{n.label}</Link>
              ))}
              </div>
              <p className="nav-group-label mt-5">Quick links</p>
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
                <Link href="/search" aria-current={pathname === "/search" ? "page" : undefined} className={navClass("/search")}>Search the site</Link>
                {!hasContact && <Link href="/contact" aria-current={pathname === "/contact" ? "page" : undefined} className={navClass("/contact")}>Contact us</Link>}
              </div>
              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                <Link href="/give" className="rounded-full bg-brand-solid px-5 py-2.5 font-semibold text-white">Give</Link>
                {!user && <Link href="/register" className="rounded-full border border-line px-5 py-2.5 font-semibold">Join TANM</Link>}
              </div>
              {user && <p className="nav-group-label mt-5">Your account</p>}
              {user ? (
                <>
                  {isPartner && <Link href="/partner" className="rounded px-2 py-2 hover:bg-soft">Partner portal</Link>}
                  {isStaff && <Link href="/admin" className="rounded px-2 py-2 hover:bg-soft">Admin</Link>}
                  <Link href="/account" className="rounded px-2 py-2 hover:bg-soft">Account</Link>
                  <button className="rounded px-2 py-2 text-left hover:bg-soft" onClick={async () => { await logout(); router.push("/"); }}>Sign out</button>
                </>
              ) : (
                <Link href="/login" className="nav-account-link mt-3 inline-flex">Already a member? Sign in</Link>
              )}
            </Container>
          </nav>
        )}
        <div className="brand-strip" aria-hidden />
      </header>
      <main id="main" className="flex-1">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="breadcrumb-bar">
            <Container className="flex items-center gap-2 py-3 text-xs">
              <Link href="/" className="breadcrumb-link">Home</Link>
              {breadcrumbs.map((crumb, index) => (
                <span key={crumb.href} className="inline-flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className="breadcrumb-separator">/</span>
                  {index === breadcrumbs.length - 1
                    ? <span aria-current="page" className="truncate font-semibold text-foreground">{crumb.label}</span>
                    : <Link href={crumb.href} className="breadcrumb-link truncate">{crumb.label}</Link>}
                </span>
              ))}
            </Container>
          </nav>
        )}
        {children}
      </main>
      <footer className="no-print mt-16 border-t border-line bg-soft">
        <div className="brand-strip" aria-hidden />
        <Container className="grid gap-8 py-12 text-sm sm:grid-cols-3">
          <div>
            <BrandLogo />
            <p className="mt-2 text-muted">{footerText ?? "Raising a generation on fire for God."}</p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold">Explore</p>
            {showHomeLink && <p><Link href="/" className="text-muted hover:text-brand">Home</Link></p>}
            {nav.slice(0, 6).map((n) => (
              <p key={n.href}><Link href={n.href} className="text-muted hover:text-brand">{n.label}</Link></p>
            ))}
            {nav.slice(6).map((n) => (
              <p key={n.href}><Link href={n.href} className="text-muted hover:text-brand">{n.label}</Link></p>
            ))}
            {!hasContact && <p><Link href="/contact" className="text-muted hover:text-brand">Contact</Link></p>}
          </div>
          <div className="space-y-1 text-muted">
            <p className="font-semibold text-foreground">Get in touch</p>
            {contact?.email && <p>{contact.email}</p>}
            {contact?.phone && <p>{contact.phone}</p>}
            {contact?.address && <p>{contact.address}</p>}
            {!contact && <p>Use the contact page to reach us.</p>}
          </div>
        </Container>
      </footer>
    </>
  );
}
