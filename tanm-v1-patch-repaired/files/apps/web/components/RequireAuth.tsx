"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { Alert, Container, Spinner } from "./ui";

/** Client-side convenience gate. The API enforces every rule again on the server. */
export function RequireAuth({ children, partnerOnly }: { children: ReactNode; partnerOnly?: boolean }) {
  const { user, loading, isPartner } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);
  if (loading || !user) return <Container><Spinner /></Container>;
  if (partnerOnly && !isPartner) {
    return (
      <Container className="max-w-xl py-14">
        <Alert kind="info">The partner portal is available to approved TANM partners. <a className="font-semibold underline" href="/partnership">Learn about partnership</a>.</Alert>
      </Container>
    );
  }
  return <>{children}</>;
}
