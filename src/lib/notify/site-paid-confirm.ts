import nodemailer from "nodemailer";
import type { SiteCheckoutWrite } from "@/lib/billing/types";
import { STAFF_NOTICE_TIMEOUT_MS } from "@/lib/notify/staff-notice";
import {
  confirmEmailOn,
  renderPaid,
  type ConfirmRec,
} from "@/lib/notify/site-paid-confirm-letter";

const DEFAULT_FROM = "empiremercenarycompany@gmail.com";

export function recFromSiteCheckout(site: SiteCheckoutWrite): ConfirmRec & { email: string } {
  const metadata = site.metadata ?? {};
  return {
    email: site.email,
    name: metadata.name || "",
    company_call_you: metadata.company_call_you || "",
    preferred_slot: metadata.preferred_slot || "",
    second_choice: metadata.preferred_slot_2 || "",
    seat_slot: metadata.seat_slot || "",
  };
}

/** Only the exact string 1 turns this on. Unset stays off, and nobody is mailed. */
export { confirmEmailOn };

/**
 * Paid confirmation after a first successful site checkout (invite === true).
 * Missing SMTP config skips quietly. A mail failure stays here.
 */
export async function sendSitePaidConfirmation(site: SiteCheckoutWrite): Promise<void> {
  if (!confirmEmailOn()) return;
  const rec = recFromSiteCheckout(site);
  const to = rec.email.trim().toLowerCase();
  const user = (process.env.EMC_NOTIFY_SMTP_USER || DEFAULT_FROM).trim();
  const pass = (process.env.EMC_NOTIFY_SMTP_PASSWORD || "").replace(/\s+/g, "");
  if (!to || !user || !pass) return;
  const letter = renderPaid(rec);
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: STAFF_NOTICE_TIMEOUT_MS,
    greetingTimeout: STAFF_NOTICE_TIMEOUT_MS,
    socketTimeout: STAFF_NOTICE_TIMEOUT_MS,
    auth: { user, pass },
  });
  const pending = transport
    .sendMail({
      from: `Empire Mercenary Company <${user}>`,
      replyTo: DEFAULT_FROM,
      to,
      subject: letter.subject,
      text: `${letter.preview}\n\n${letter.text}`,
      html: letter.html,
    })
    .then(
      (info) => ({ status: "sent" as const, messageId: typeof info.messageId === "string" ? info.messageId : null }),
      () => ({ status: "failed" as const, messageId: null }),
    );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timed = new Promise<{ status: "failed"; messageId: null }>((resolve) => {
    timer = setTimeout(() => resolve({ status: "failed", messageId: null }), STAFF_NOTICE_TIMEOUT_MS);
  });
  try {
    const result = await Promise.race([pending, timed]);
    const line = JSON.stringify({ status: result.status, kind: "paid" });
    if (result.status === "sent") console.info(line);
    else console.error(line);
  } finally {
    if (timer) clearTimeout(timer);
    try {
      transport.close();
    } catch {
      // The socket is already closed.
    }
  }
}
