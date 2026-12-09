import { NextResponse } from "next/server";
import { fridayNudgeEnabled, sendFridayNudges, type NudgePlayer } from "@/lib/notify/friday-nudge";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

export const dynamic = "force-dynamic";

/** Built and disabled. No schedule is registered until John approves the wording. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!fridayNudgeEnabled(process.env.FRIDAY_NUDGE_ENABLED)) {
    return NextResponse.json({ sent: 0, enabled: false });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ sent: 0, enabled: true });
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data: players } = await supabase
    .from("player_intake")
    .select("user_id, friday_nudge")
    .eq("friday_nudge", true);
  const list: NudgePlayer[] = [];
  for (const row of players ?? []) {
    const { data: character } = await supabase.from("characters").select("id").eq("user_id", row.user_id).maybeSingle();
    if (!character?.id) continue;
    const { data: open } = await supabase.rpc("growth_open_for", {
      p_character_id: character.id,
      p_event_date: new Date().toISOString().slice(0, 10),
    });
    if (!open) continue;
    const { data: profile } = await supabase.from("profiles").select("email").eq("id", row.user_id).maybeSingle();
    if (!profile?.email) continue;
    list.push({
      characterId: character.id,
      email: String(profile.email),
      weekStart: new Date().toISOString().slice(0, 10),
    });
  }
  const user = process.env.EMC_NOTIFY_SMTP_USER?.trim();
  const pass = process.env.EMC_NOTIFY_SMTP_PASSWORD;
  const result = await sendFridayNudges({
    enabled: true,
    players: list,
    transport: {
      async send(message) {
        if (!user || !pass) return;
        const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
        await transport.sendMail({ from: user, to: message.to, subject: message.subject, text: message.text });
      },
    },
    log: {
      async alreadySent(characterId, weekStart) {
        const { data } = await supabase
          .from("checkin_nudges")
          .select("id")
          .eq("character_id", characterId)
          .eq("week_start", weekStart)
          .eq("kind", "friday")
          .maybeSingle();
        return Boolean(data);
      },
      async record(characterId, weekStart) {
        await supabase.from("checkin_nudges").insert({ character_id: characterId, week_start: weekStart, kind: "friday" });
      },
    },
  });
  return NextResponse.json(result);
}
