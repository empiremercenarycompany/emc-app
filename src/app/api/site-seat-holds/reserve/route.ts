import { authorizeSiteSeatHoldRequest } from "@/lib/billing/site-seat-hold-secret";
import { reserveSiteSeatHold } from "@/lib/billing/site-seat-holds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function statusFor(code: string | undefined, ok: boolean): number {
  if (ok) return 200;
  if (code === "unauthorized") return 401;
  if (code === "rate_limited") return 429;
  if (code === "full" || code === "pair_no_room" || code === "hold_exists" || code === "closed") return 409;
  if (code === "unavailable") return 503;
  return 400;
}

/** Server-to-server only. The website sends Authorization: Bearer $EMC_SITE_SEAT_HOLD_SECRET. */
export async function POST(request: Request) {
  const auth = authorizeSiteSeatHoldRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, code: "invalid_body", error: "Send a JSON body." }, { status: 400 });
  const result = await reserveSiteSeatHold(auth.secret, {
    email: String(body.email ?? ""),
    name: String(body.name ?? ""),
    timeslotId: String(body.timeslot_id ?? ""),
    startsOn: String(body.starts_on ?? ""),
    partySize: typeof body.party_size === "number" ? body.party_size : Number(body.party_size ?? 1),
    plan: typeof body.plan === "string" ? body.plan : undefined,
    expiresAt: typeof body.expires_at === "string" ? body.expires_at : null,
    signupSrc: typeof body.signup_src === "string" ? body.signup_src : null,
    ipHash: typeof body.ip_hash === "string" ? body.ip_hash : null,
    metadata: body.metadata && typeof body.metadata === "object" ? (body.metadata as Record<string, unknown>) : {},
    holdToken: typeof body.hold_token === "string" ? body.hold_token : null,
  });
  return Response.json(result, { status: statusFor(result.code, result.ok) });
}
