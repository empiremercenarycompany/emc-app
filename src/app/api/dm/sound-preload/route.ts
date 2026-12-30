import { authorizeDmPrepIntakeRequest } from "@/lib/dm-dashboard/secret";
import { SOUND_MAX_BYTES } from "@/lib/dm-dashboard/sound-library";
import { createAnonClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mimeFor(name: string, given: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (given.startsWith("audio/")) return given;
  return "application/octet-stream";
}

/** Operator preload. Authorization: Bearer $EMC_DM_PREP_INTAKE_SECRET. One file per request. */
export async function POST(request: Request) {
  const auth = authorizeDmPrepIntakeRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const supabase = createAnonClient();
  if (!supabase) return Response.json({ ok: false, error: "Prep intake is not configured." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const key = String(form?.get("key") ?? "").trim();
  const title = String(form?.get("title") ?? "").trim();
  if (!(file instanceof File) || !key || !title) {
    return Response.json({ ok: false, error: "Send key, title, and one audio file." }, { status: 400 });
  }
  if (file.size > SOUND_MAX_BYTES) {
    return Response.json({ ok: false, error: "That sound is over 4 MB." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const { data, error } = await supabase.rpc("dm_sound_preload", {
    p_secret: auth.secret,
    p_key: key,
    p_title: title,
    p_author: String(form?.get("author") ?? ""),
    p_source: String(form?.get("source") ?? ""),
    p_license: String(form?.get("license") ?? ""),
    p_license_url: String(form?.get("license_url") ?? ""),
    p_attribution: String(form?.get("attribution") ?? ""),
    p_mime: mimeFor(file.name, file.type),
    p_bytes_b64: bytes.toString("base64"),
  });
  if (error) {
    const message = /not allowed/i.test(error.message) ? "Prep intake is not configured." : "The sound could not be stored.";
    return Response.json({ ok: false, error: message }, { status: /not allowed/i.test(error.message) ? 503 : 500 });
  }
  return Response.json(data ?? { ok: true });
}
