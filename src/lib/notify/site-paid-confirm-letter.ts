/** Paid confirmation letter. Wording matches site/lib/confirm-email.js (John approved v2, Nov 30, 2026). */

export type ConfirmRec = {
  email?: string;
  name?: string;
  company_call_you?: string;
  preferred_slot?: string;
  second_choice?: string;
  seat_slot?: string;
};

const SLOT_WORDS: Record<string, string> = {
  morning: "8 AM to 11 AM",
  daytime: "1 to 4 PM",
  evening: "7 to 10 PM",
  afternoon: "1 to 4 PM",
};

const APP_URL = "https://emc.thegiantdungeonmaster.com";
const TERMS_URL = "https://empiremercenarycompany.com/terms";
const SHIELDMATE_URL = "https://empiremercenarycompany.com/signup?src=friend";
export const DEFAULT_FROM = "empiremercenarycompany@gmail.com";

/** Only the exact string 1 turns this on. */
export function confirmEmailOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.EMC_CONFIRM_EMAIL === "1";
}

export function firstName(rec: ConfirmRec): string {
  const called = typeof rec.company_call_you === "string" ? rec.company_call_you.trim() : "";
  if (called && !called.includes("@")) return called.slice(0, 80);
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  if (!name || name.includes("@")) return "Recruit";
  const first = name.split(/\s+/)[0].replace(/[^\p{L}\p{M}'-]/gu, "").slice(0, 40);
  return first || "Recruit";
}

export function paidSlotLine(rec: ConfirmRec): string {
  const raw = rec.seat_slot || rec.preferred_slot || "";
  const key = raw.trim().toLowerCase().split(":")[0] ?? "";
  return SLOT_WORDS[key] || "";
}

/** Uses the slot already on the letter. There is no squad name on this record. */
export function paidSeatLockedLine(rec: ConfirmRec): string {
  const slot = paidSlotLine(rec);
  return slot
    ? `Your seat in the squad and the time you chose, ${slot}, is locked in.`
    : "Your seat in the squad and the time you chose is locked in.";
}

function escapeHtml(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderPaid(rec: ConfirmRec = {}): {
  kind: "paid";
  subject: string;
  preview: string;
  text: string;
  html: string;
} {
  const name = firstName(rec);
  const slot = paidSlotLine(rec);
  const locked = paidSeatLockedLine(rec);
  const email = String(rec.email || "").trim().toLowerCase();
  const asked = slot
    ? `Your slot is ${slot}, every other Saturday. Depending on that slot, your first session is January 2 or January 9, 2027.`
    : "Depending on your slot, your first session is January 2 or January 9, 2027.";
  const text = [
    `${name},`,
    "",
    "The Empire Mercenary Company has accepted your enlistment. Your spot is locked in.",
    "",
    `${asked} The new adventure opens Saturday, January 2, 2027. ${locked}`,
    "",
    "Come to Empire Strength and Fitness, 1539 E Piper St, Idaho Falls. The Company meets in its own clubhouse, with its own entrance. You walk into a game room, not a weight room.",
    "",
    "You bring nothing. Your mini, character sheet, and dice are waiting at your first session. No D&D experience is needed. A professional Dungeon Master teaches the game as you play, and we use the 2024 D&D rules.",
    "",
    "One monthly price covers workout programming from a coach and a seat at a professional Dungeon Master's table. $120 includes your Empire Strength and Fitness membership. $60 is for current Empire members. If your gym membership ends, your EMC rate moves to $120, which includes the gym membership.",
    "",
    `Watch your email for your invite to the EMC app. Use this same email (${email}).`,
    `Or open ${APP_URL}. The app signs you in with a link emailed to you. You can set goals in the app before your squad first meets. The Company's terms take effect January 2, 2027, and you can start on those goals before then: ${TERMS_URL}`,
    "",
    "--------------------------------",
    "YOUR PLACE",
    "--------------------------------",
    ...(slot ? [`Slot: ${slot}`] : []),
    "First session: January 2 or January 9, 2027, depending on your slot.",
    "Where: Empire Strength and Fitness, 1539 E Piper St, Idaho Falls",
    "        The clubhouse has its own entrance. You walk into a game room, not a weight room.",
    "Bring: Nothing. Your mini, character sheet, and dice are waiting at your first session.",
    "Payment: Your first month is paid, and your spot is locked in.",
    `         ${locked}`,
    "         $120/month includes the gym membership.",
    "         $60/month is for current Empire members.",
    `App: ${APP_URL}, using ${email}`,
    `Terms: ${TERMS_URL} (effective January 2, 2027)`,
    `Contact: ${DEFAULT_FROM}`,
    "--------------------------------",
    "",
    "Bring your Shieldmate. If a friend enlists within 14 days, picks your session time and puts your name under 'Who invited you?', you'll be in the same squad, you each get $20 off your first two months, and you both start proficient in something you grew up doing together.",
    "",
    "A line you can send them:",
    "I just joined the Empire Mercenary Company. Enlist in the next 14 days, pick my session time, put my name under 'Who invited you?', and we'll be in the same squad with $20 off our first two months each: empiremercenarycompany.com/signup?src=friend",
    "",
    `Questions? Write to ${DEFAULT_FROM}.`,
    "",
    "You start as a recruit. The rest is earned.",
    "",
    "The Empire Mercenary Company",
    "Build Your Legend, Become the Hero.",
  ].join("\n");

  const slotRow = slot ? `<strong>Slot:</strong> ${escapeHtml(slot)}<br>\n      ` : "";
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Your enlistment is accepted, ${escapeHtml(name)}</title>
</head>
<body style="margin:0;background:#C4B08A;color:#111111;font-family:Georgia,'Times New Roman',Times,serif;font-size:16px;line-height:1.5;">
  <span style="display:none;max-height:0;overflow:hidden;">Your spot is locked in. Here's your date, and what comes next.</span>
  <div style="max-width:560px;margin:0 auto;padding:28px 22px;background:#E0D0A8;">
    <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#5C4A32;">The Empire Mercenary Company</p>
    <p style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.25;font-weight:bold;color:#111111;">Your enlistment is accepted</p>
    <p style="margin:0 0 14px;">${escapeHtml(name)},</p>
    <p style="margin:0 0 14px;">The Empire Mercenary Company has accepted your enlistment. Your spot is locked in.</p>
    <p style="margin:0 0 14px;">${escapeHtml(asked)} The new adventure opens Saturday, January 2, 2027. ${escapeHtml(locked)}</p>
    <p style="margin:0 0 14px;">Come to Empire Strength and Fitness, 1539 E Piper St, Idaho Falls. The Company meets in its own clubhouse, with its own entrance. You walk into a game room, not a weight room.</p>
    <p style="margin:0 0 14px;">You bring nothing. Your mini, character sheet, and dice are waiting at your first session. No D&amp;D experience is needed. A professional Dungeon Master teaches the game as you play, and we use the 2024 D&amp;D rules.</p>
    <p style="margin:0 0 14px;">One monthly price covers workout programming from a coach and a seat at a professional Dungeon Master's table. $120 includes your Empire Strength and Fitness membership. $60 is for current Empire members. If your gym membership ends, your EMC rate moves to $120, which includes the gym membership.</p>
    <p style="margin:0 0 18px;">Watch your email for your invite to the EMC app. Use this same email (${escapeHtml(email)}).<br>Or open <a href="${APP_URL}" style="color:#B11217;">emc.thegiantdungeonmaster.com</a>. The app signs you in with a link emailed to you. You can set goals in the app before your squad first meets. The Company's <a href="${TERMS_URL}" style="color:#B11217;">terms</a> take effect January 2, 2027, and you can start on those goals before then.</p>
    <div style="margin:0 0 18px;padding:16px 16px 14px;background:#F4F1E8;border:1px solid #8A7A58;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.45;color:#111111;">
      <p style="margin:0 0 10px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;font-weight:bold;color:#5C4A32;">Your place</p>
      <p style="margin:0 0 8px;">${slotRow}<strong>First session:</strong> January 2 or January 9, 2027, depending on your slot.</p>
      <p style="margin:0 0 8px;"><strong>Where:</strong> Empire Strength and Fitness, 1539 E Piper St, Idaho Falls. The clubhouse has its own entrance. You walk into a game room, not a weight room.</p>
      <p style="margin:0 0 8px;"><strong>Bring:</strong> Nothing. Your mini, character sheet, and dice are waiting at your first session.</p>
      <p style="margin:0 0 8px;"><strong>Payment:</strong> Your first month is paid, and your spot is locked in. ${escapeHtml(locked)} $120/month includes the gym membership. $60/month is for current Empire members.</p>
      <p style="margin:0 0 8px;"><strong>App:</strong> <a href="${APP_URL}" style="color:#B11217;">emc.thegiantdungeonmaster.com</a>, using ${escapeHtml(email)}</p>
      <p style="margin:0;"><strong>Terms:</strong> <a href="${TERMS_URL}" style="color:#B11217;">empiremercenarycompany.com/terms</a> (effective January 2, 2027)<br>
      <strong>Contact:</strong> <a href="mailto:${DEFAULT_FROM}" style="color:#B11217;">${DEFAULT_FROM}</a></p>
    </div>
    <p style="margin:0 0 14px;">Bring your Shieldmate. If a friend enlists within 14 days, picks your session time and puts your name under 'Who invited you?', you'll be in the same squad, you each get $20 off your first two months, and you both start proficient in something you grew up doing together.</p>
    <p style="margin:0 0 14px;">A line you can send them:<br>
    I just joined the Empire Mercenary Company. Enlist in the next 14 days, pick my session time, put my name under 'Who invited you?', and we'll be in the same squad with $20 off our first two months each: <a href="${SHIELDMATE_URL}" style="color:#B11217;">empiremercenarycompany.com/signup?src=friend</a></p>
    <p style="margin:0 0 18px;">Questions? Write to <a href="mailto:${DEFAULT_FROM}" style="color:#B11217;">${DEFAULT_FROM}</a>.</p>
    <p style="margin:0;">You start as a recruit. The rest is earned.<br>
    The Empire Mercenary Company<br>
    Build Your Legend, Become the Hero.</p>
  </div>
</body>
</html>`;

  return {
    kind: "paid",
    subject: `Your enlistment is accepted, ${name}`,
    preview: "Your spot is locked in. Here's your date, and what comes next.",
    text,
    html,
  };
}
