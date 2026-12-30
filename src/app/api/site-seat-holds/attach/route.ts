import { authorizeSiteSeatHoldRequest } from "@/lib/billing/site-seat-hold-secret";
import { attachSiteSeatHoldCheckout } from "@/lib/billing/site-seat-holds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-to-server only. Stores the Checkout Session on an active hold. */
export async function POST(request: Request) {
  const auth = authorizeSiteSeatHoldRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof body?.hold_token === "string" ? body.hold_token.trim() : "";
  const checkoutSessionId = typeof body?.checkout_session_id === "string" ? body.checkout_session_id.trim() : "";
  if (!token || !checkoutSessionId) {
    return Response.json({ ok: false, code: "invalid_body", error: "Send hold_token and checkout_session_id." }, { status: 400 });
  }
  const attached = await attachSiteSeatHoldCheckout(auth.secret, {
    token,
    checkoutSessionId,
    checkoutExpiresAt: typeof body?.checkout_expires_at === "string" ? body.checkout_expires_at : null,
    signupId: typeof body?.signup_id === "string" ? body.signup_id : null,
  });
  return Response.json({ ok: attached, attached }, { status: attached ? 200 : 409 });
}
