/** Sign-in URL that returns to a same-origin path after the session opens. */
export function signInHref(next: string): string {
  return `/sign-in?next=${encodeURIComponent(safeNextPath(next))}`;
}

/** Next.js search params are a string, or a list when the same key appears twice. */
export function firstSearchParam(value: string | string[] | null | undefined): string {
  if (Array.isArray(value)) return firstSearchParam(value[0]);
  return typeof value === "string" ? value : "";
}

/** Same-origin path only. `//host` and `/\host` are not paths. */
export function safeNextPath(next: string | string[] | null | undefined): string {
  const raw = firstSearchParam(next);
  if (!raw) return "/";
  const text = raw.trim();
  if (text.startsWith("http://") || text.startsWith("https://")) {
    try {
      const url = new URL(text);
      const inner = url.searchParams.get("next");
      if (inner) return safeNextPath(inner);
      return safeNextPath(`${url.pathname}${url.search}`);
    } catch {
      return "/";
    }
  }
  if (!text.startsWith("/") || text.startsWith("//") || text.startsWith("/\\")) return "/";
  if (text === "/auth/callback" || text.startsWith("/auth/callback?")) {
    try {
      const url = new URL(text, "https://example.invalid");
      return safeNextPath(url.searchParams.get("next"));
    } catch {
      return "/";
    }
  }
  return text;
}

const CONFIRM_TYPES = ["email", "magiclink", "signup"] as const;
export type ConfirmOtpType = (typeof CONFIRM_TYPES)[number];

/** Only the email link types. Anything else is refused before verifyOtp. */
export function confirmOtpType(value: string | string[] | null | undefined): ConfirmOtpType | null {
  const type = firstSearchParam(value);
  if (!type || !(CONFIRM_TYPES as readonly string[]).includes(type)) return null;
  return type as ConfirmOtpType;
}

export const LINK_USED_OR_EXPIRED = "That link expired or was already used. Request another.";
