"use server";

import { headers } from "next/headers";
import { lostLinkNote } from "@/lib/billing/lost-link";
import { originFromHost } from "@/lib/billing/origin";
import { siteCheckoutOpen } from "@/lib/billing/resume-site-checkout";
import { resumeRateAllows, signResumeToken } from "@/lib/billing/resume-token";
import { stripeWebhookSecret } from "@/lib/billing/stripe";
import { normalizeSignupEmail } from "@/lib/billing/site-checkout";
import { PAYMENT_STEP } from "@/lib/rules/public-copy";
import { sendStaffNotice } from "@/lib/notify/staff-notice";
import { createAnonClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

function mailConfigured(): boolean {
  return Boolean(process.env.EMC_NOTIFY_SMTP_USER?.trim() && process.env.EMC_NOTIFY_SMTP_PASSWORD);
}

/** SMTP, the resume secret, and the anon client. A missing piece cannot send a link. */
function canSendLink(): boolean {
  return mailConfigured() && Boolean(stripeWebhookSecret()) && Boolean(createAnonClient());
}

/**
 * Emails a fresh /pay link when a site checkout is still open.
 * A missing signup gets the same reply as a sent link.
 */
export async function sendLostCheckoutLink(formData: FormData): Promise<ActionResult> {
  const email = normalizeSignupEmail(String(formData.get("email") ?? ""));
  if (!email) return { error: "Use the email you enlisted with." };
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!resumeRateAllows(`lost-link:${ip}`) || !resumeRateAllows(`lost-link:${email}`)) {
    return { error: "Wait a moment, then try again." };
  }
  if (!canSendLink()) return { ok: true, note: lostLinkNote(false) };

  if (await siteCheckoutOpen(email)) {
    const token = signResumeToken(email);
    if (token) {
      const origin = originFromHost(
        requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"),
        requestHeaders.get("x-forwarded-proto"),
        process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://emc.thegiantdungeonmaster.com",
      );
      const link = `${origin}/pay?token=${encodeURIComponent(token)}`;
      await sendStaffNotice(
        "Pay for your seat",
        [
          { label: "Link", value: link },
          { label: "Next", value: `${PAYMENT_STEP} The link does not include your email address.` },
        ],
        email,
      );
    }
  }
  return { ok: true, note: lostLinkNote(true) };
}
