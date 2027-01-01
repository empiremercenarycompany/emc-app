const WAIT = "Wait a moment, then ask for another link.";
const EMAIL = "That email does not look right.";
const CLOSED = "Sign-in links are not open yet. Tell your coach in person.";
const FAILED = "The sign-in link could not be sent. Try again in a moment.";

/** Phrases we wrote. Anything else from the auth service stays off the screen. */
const SAFE = new Set(["Check your email for the sign-in link."]);

/** Seconds from a Supabase email rate-limit message, if it named them. */
export function retryAfterSeconds(message: string): number | null {
  const match = /after (\d+) seconds?/i.exec(message);
  if (!match) return null;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function signInWaitMessage(seconds: number): string {
  const whole = Math.max(1, Math.ceil(seconds));
  return `Wait ${whole} second${whole === 1 ? "" : "s"}, then ask for another link.`;
}

/** Player-facing text for a sign-in failure. Status codes and mail errors stay off the screen. */
export function signInError(message: string): string {
  const text = message.trim();
  if (!text) return FAILED;
  if (SAFE.has(text)) return text;
  if (/rate limit|only request this after|too many requests/i.test(text)) {
    const seconds = retryAfterSeconds(text);
    return seconds ? signInWaitMessage(seconds) : WAIT;
  }
  if (/invalid format|unable to validate email|valid email/i.test(text)) return EMAIL;
  if (/signups not allowed|otp.*disabled|provider is not enabled/i.test(text)) return CLOSED;
  return FAILED;
}
