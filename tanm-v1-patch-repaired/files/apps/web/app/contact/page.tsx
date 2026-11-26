"use client";

import { useState } from "react";
import { Alert, Button, Container, Input, PageHeader, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      await api("/contact", { body: form, noAuth: true });
      setState("sent");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send your message");
      setState("error");
    }
  };

  return (
    <>
      <PageHeader title="Contact us" subtitle="We would love to hear from you." />
      <Container className="max-w-xl py-10">
        {state === "sent" ? (
          <Alert kind="success">Thank you. Your message has been received and our team will respond soon.</Alert>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Input label="Your name" required maxLength={120} value={form.name} onChange={set("name")} />
            <Input label="Email" type="email" required value={form.email} onChange={set("email")} />
            <Input label="Subject (optional)" maxLength={150} value={form.subject} onChange={set("subject")} />
            <Textarea label="Message" required maxLength={3000} value={form.message} onChange={set("message")} />
            {/* honeypot: hidden from people and assistive tech; bots fill it in */}
            <div aria-hidden className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} /></label></div>
            {state === "error" && <Alert kind="error">{error}</Alert>}
            <Button disabled={state === "sending"}>{state === "sending" ? "Sending..." : "Send message"}</Button>
          </form>
        )}
      </Container>
    </>
  );
}
