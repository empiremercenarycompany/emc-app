import { createHash, timingSafeEqual } from "node:crypto";

const MIN_SECRET = 16;

export function dmPrepIntakeSecret(): string | null {
  const value = process.env.EMC_DM_PREP_INTAKE_SECRET?.trim() ?? "";
  return value.length >= MIN_SECRET ? value : null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time compare. Both sides are hashed so unequal lengths do not leak. */
export function dmPrepIntakeSecretMatches(provided: string | null | undefined, expected: string | null): boolean {
  if (!expected) return false;
  const given = (provided ?? "").trim();
  return timingSafeEqual(digest(given), digest(expected)) && given === expected;
}

export function readBearerSecret(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)\s*$/i);
  return match?.[1] ?? null;
}

export function authorizeDmPrepIntakeRequest(
  request: Request,
): { ok: true; secret: string } | { ok: false; status: number; error: string } {
  const expected = dmPrepIntakeSecret();
  if (!expected) return { ok: false, status: 503, error: "Prep intake is not configured." };
  const provided = readBearerSecret(request.headers.get("authorization"));
  if (!dmPrepIntakeSecretMatches(provided, expected)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true, secret: expected };
}
