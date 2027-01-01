"use client";

import { useEffect, useRef, useState } from "react";
import { retryAfterSeconds, signInError, signInWaitMessage } from "@/lib/rules/auth-error";
import { createBrowser } from "@/lib/supabase/browser";
import { MISSING_ENV } from "@/lib/supabase/env";

const DEFAULT_COOLDOWN_MS = 60_000;
const RATE_LIMIT = /rate limit|only request this after|too many requests/i;

export function SignInForm({ nextPath = "/" }: { nextPath?: string }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const remainingMs = cooldownUntil != null ? Math.max(0, cooldownUntil - now) : 0;
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const canResend = remainingMs <= 0;

  useEffect(() => {
    if (!sent && cooldownUntil == null) return;
    statusRef.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sent, cooldownUntil]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sent && !canResend) return;
    const supabase = createBrowser();
    if (!supabase) {
      setMessage(MISSING_ENV);
      return;
    }
    setPending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}` },
    });
    setPending(false);
    if (error) {
      const limited = RATE_LIMIT.test(error.message);
      const seconds = retryAfterSeconds(error.message) ?? (limited ? 60 : null);
      setMessage(seconds ? signInWaitMessage(seconds) : signInError(error.message));
      if (seconds) {
        setSent(true);
        setNow(Date.now());
        setCooldownUntil(Date.now() + seconds * 1000);
      }
      return;
    }
    setSent(true);
    setNow(Date.now());
    setCooldownUntil(Date.now() + DEFAULT_COOLDOWN_MS);
    setMessage(null);
  }

  const sendLabel = pending
    ? "Opening the gates..."
    : sent
      ? canResend
        ? "Send the link again"
        : `Send the link again in ${remainingSeconds}s`
      : "Send my sign-in link";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {configured ? null : <p role="alert">{MISSING_ENV}</p>}
      <label className="flex flex-col gap-1">
        Email
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <p className="text-sm text-mute">Open the link in Safari or Chrome, not inside your mail app.</p>
      <button className="primary" disabled={pending || !configured || (sent && !canResend)} type="submit">
        {sendLabel}
      </button>
      <p className="text-sm text-mute">Already with the Company? The same link brings you back.</p>
      <p className="text-sm text-mute">Enlisted on empiremercenarycompany.com? Use the same email.</p>
      <p className="text-sm text-mute">
        New here? Start at{" "}
        <a href="https://empiremercenarycompany.com">empiremercenarycompany.com</a>.
      </p>
      {message ? <p role="alert">{message}</p> : null}
      {sent ? (
        <>
          <p ref={statusRef} tabIndex={-1} role="status">
            Check your email. The link is for {email}.
          </p>
          <p>Check spam if it is not in your inbox.</p>
        </>
      ) : null}
    </form>
  );
}
