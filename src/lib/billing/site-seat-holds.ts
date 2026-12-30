import { createAnonClient } from "@/lib/supabase/server";

export type SiteSeatHold = {
  id?: string;
  hold_token?: string;
  email?: string;
  name?: string;
  timeslot_id?: string;
  starts_on?: string;
  party_size?: number;
  plan?: string;
  status?: string;
  expires_at?: string;
  signup_src?: string | null;
  checkout_session_id?: string | null;
  checkout_expires_at?: string | null;
  signup_id?: string | null;
};

export type ReserveHoldResult = {
  ok: boolean;
  reused?: boolean;
  code?: string;
  error?: string;
  hold?: SiteSeatHold;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export async function reserveSiteSeatHold(
  secret: string,
  input: {
    email: string;
    name: string;
    timeslotId: string;
    startsOn: string;
    partySize?: number;
    plan?: string;
    expiresAt?: string | null;
    signupSrc?: string | null;
    ipHash?: string | null;
    metadata?: Record<string, unknown>;
    holdToken?: string | null;
  },
): Promise<ReserveHoldResult> {
  const supabase = createAnonClient();
  if (!supabase) return { ok: false, code: "unavailable", error: "Holds are not configured." };
  const { data, error } = await supabase.rpc("reserve_site_seat_hold", {
    p_secret: secret,
    p_email: input.email,
    p_name: input.name,
    p_timeslot_id: input.timeslotId,
    p_starts_on: input.startsOn,
    p_party_size: input.partySize ?? 1,
    p_plan: input.plan ?? "emc_gym_monthly",
    p_expires_at: input.expiresAt ?? null,
    p_signup_src: input.signupSrc ?? null,
    p_ip_hash: input.ipHash ?? null,
    p_metadata: input.metadata ?? {},
    p_hold_token: input.holdToken ?? null,
  });
  if (error) return { ok: false, code: "unavailable", error: "Could not reserve a seat." };
  const row = asRecord(data);
  if (!row) return { ok: false, code: "unavailable", error: "Could not reserve a seat." };
  return {
    ok: row.ok === true,
    reused: row.reused === true,
    code: typeof row.code === "string" ? row.code : undefined,
    error: typeof row.error === "string" ? row.error : undefined,
    hold: asRecord(row.hold) as SiteSeatHold | undefined,
  };
}

export async function getSiteSeatHold(secret: string, token: string): Promise<SiteSeatHold | null> {
  const supabase = createAnonClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_site_seat_hold", { p_secret: secret, p_token: token });
  if (error || !data || typeof data !== "object") return null;
  if ("code" in data && (data as { code?: unknown }).code === "unauthorized") return null;
  return data as SiteSeatHold;
}

export async function releaseSiteSeatHold(secret: string, token: string): Promise<boolean> {
  const supabase = createAnonClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("release_site_seat_hold", { p_secret: secret, p_token: token });
  return !error && data === true;
}

export async function attachSiteSeatHoldCheckout(
  secret: string,
  input: { token: string; checkoutSessionId: string; checkoutExpiresAt?: string | null; signupId?: string | null },
): Promise<boolean> {
  const supabase = createAnonClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("attach_site_seat_hold_checkout", {
    p_secret: secret,
    p_token: input.token,
    p_checkout_session_id: input.checkoutSessionId,
    p_checkout_expires_at: input.checkoutExpiresAt ?? null,
    p_signup_id: input.signupId ?? null,
  });
  return !error && data === true;
}

export async function convertSiteSeatHold(
  secret: string,
  token: string,
  checkoutSessionId: string | null,
): Promise<{ ok: boolean; result: string; idempotent?: boolean }> {
  const supabase = createAnonClient();
  if (!supabase) return { ok: false, result: "unavailable" };
  const { data, error } = await supabase.rpc("convert_site_seat_hold", {
    p_secret: secret,
    p_token: token,
    p_checkout_session_id: checkoutSessionId,
  });
  if (error || !data || typeof data !== "object") return { ok: false, result: "unavailable" };
  const row = data as { ok?: unknown; result?: unknown; idempotent?: unknown };
  return {
    ok: row.ok === true,
    result: typeof row.result === "string" ? row.result : "unavailable",
    idempotent: row.idempotent === true,
  };
}

export async function expireSiteSeatHoldCheckout(secret: string, checkoutSessionId: string): Promise<boolean> {
  const supabase = createAnonClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("expire_site_seat_hold_checkout", {
    p_secret: secret,
    p_checkout_session_id: checkoutSessionId,
  });
  return !error && data === true;
}
