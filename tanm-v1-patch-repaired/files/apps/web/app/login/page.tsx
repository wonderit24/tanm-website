"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Button, Container, Input } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { safeNext } from "@/lib/safe-redirect";

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password);
      router.push(next);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "Too many attempts. Please wait a minute." : "Invalid email or password.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <Alert kind="error">{error}</Alert>}
      <Button className="w-full" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</Button>
      <p className="text-center text-sm text-muted">
        <Link href="/forgot-password" className="underline">Forgot password?</Link> | <Link href="/register" className="underline">Create an account</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Container className="max-w-md py-14">
      <h1 className="mb-6 text-2xl font-bold">Sign in</h1>
      <Suspense><LoginForm /></Suspense>
    </Container>
  );
}
