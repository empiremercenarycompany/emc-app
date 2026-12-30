import { authorizeSiteSeatHoldRequest } from "@/lib/billing/site-seat-hold-secret";
import { releaseSiteSeatHold } from "@/lib/billing/site-seat-holds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-to-server only. Releases an active hold by token. */
export async function POST(request: Request) {
  const auth = authorizeSiteSeatHoldRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof body?.hold_token === "string" ? body.hold_token.trim() : "";
  if (!token) return Response.json({ ok: false, code: "invalid_token", error: "Send hold_token." }, { status: 400 });
  const released = await releaseSiteSeatHold(auth.secret, token);
  return Response.json({ ok: released, released });
}
