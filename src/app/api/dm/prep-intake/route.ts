import { createHash } from "node:crypto";
import { authorizeDmPrepIntakeRequest } from "@/lib/dm-dashboard/secret";
import { parsePrepDocx, snapshotWithoutImages } from "@/lib/dm-dashboard/parse";
import { MAX_UPLOAD_BYTES } from "@/lib/dm-dashboard/ooxml";
import { createAnonClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-to-server only. The prep assistant sends Authorization: Bearer $EMC_DM_PREP_INTAKE_SECRET. */
export async function POST(request: Request) {
  const auth = authorizeDmPrepIntakeRequest(request);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const supabase = createAnonClient();
  if (!supabase) return Response.json({ ok: false, error: "Prep intake is not configured." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const sourceDocId = String(form?.get("source_doc_id") ?? "").trim();
  if (!(file instanceof File)) {
    return Response.json({ ok: false, error: "Send the .docx as file." }, { status: 400 });
  }
  if (!sourceDocId) {
    return Response.json({ ok: false, error: "Send source_doc_id." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ ok: false, error: "That file is over 4.5 MB." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  const parsed = parsePrepDocx(bytes);
  const snapshot = parsed.ok ? parsed.snapshot : parsed.snapshot;
  const stored = snapshot ? snapshotWithoutImages({ ...snapshot, images: snapshot.images }) : null;
  if (snapshot) {
    stored!.images = snapshot.images;
  }

  const locked = snapshot?.header.locked === true;
  const parseError = parsed.ok ? (locked ? null : "Status must be LOCKED.") : parsed.error;
  const { data, error } = await supabase.rpc("dm_prep_intake", {
    p_secret: auth.secret,
    p_source_doc_id: sourceDocId,
    p_filename: file.name || "prep.docx",
    p_content_hash: hash,
    p_original_b64: Buffer.from(bytes).toString("base64"),
    p_parsed: stored,
    p_warnings: snapshot?.warnings ?? [],
    p_parse_error: parseError,
    p_session_date: snapshot?.header.sessionDate ?? null,
    p_squad_names: snapshot?.header.squads ?? [],
    p_start_time: snapshot?.header.startTime ?? null,
    p_sessions_all: snapshot?.header.sessionsAll === true,
  });

  if (error) {
    const message = /not allowed/i.test(error.message) ? "Prep intake is not configured." : "The prep could not be stored.";
    return Response.json({ ok: false, error: message }, { status: /not allowed/i.test(error.message) ? 503 : 500 });
  }

  const result = (data ?? {}) as Record<string, unknown>;
  const status = result.ok === false ? 409 : 200;
  return Response.json(
    {
      ok: result.ok !== false,
      reused: result.reused === true,
      inbox: result.inbox === true,
      session_id: result.session_id ?? null,
      session_ids: result.session_ids ?? null,
      version_id: result.version_id ?? null,
      status: result.status ?? null,
      warnings: result.warnings ?? snapshot?.warnings ?? [],
      error: result.error ?? (parsed.ok ? null : parsed.error),
    },
    { status },
  );
}
