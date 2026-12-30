import { authorizeSiteSeatHoldRequest } from "@/lib/billing/site-seat-hold-secret";
import { getSiteSeatHold } from "@/lib/billing/site-seat-holds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-to-server only. Looks up a hold by token. Email alone is not enough. */
export async function POST(request: Request) {
  const auth = authorizeSiteSeatHoldRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof body?.hold_token === "string" ? body.hold_token.trim() : "";
  if (!token) return Response.json({ ok: false, code: "invalid_token", error: "Send hold_token." }, { status: 400 });
  const hold = await getSiteSeatHold(auth.secret, token);
  if (!hold) return Response.json({ ok: false, code: "not_found" }, { status: 404 });
  return Response.json({ ok: true, hold });
}
