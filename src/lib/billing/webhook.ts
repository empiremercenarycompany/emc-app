import Stripe from "stripe";
import { billingWriteFromEvent, siteCheckoutFromSession } from "@/lib/billing/normalize";
import { notifyStaffOfPayment } from "@/lib/billing/notices";
import { recordBillingEvent, recordSiteCheckoutOnly } from "@/lib/billing/record";
import { sendAppInvite } from "@/lib/billing/app-invite";
import { flagOversoldPayment, paidSeatFromEvent } from "@/lib/billing/oversold";
import { convertSiteSeatHold, expireSiteSeatHoldCheckout } from "@/lib/billing/site-seat-holds";
import { safeBillingMessage, stripeWebhookSecret } from "@/lib/billing/stripe";
import { NO_TIME_SUBJECT, OWNER_ALERT_EMAIL, noTimeNotice } from "@/lib/notify/no-time";
import { sendStaffNotice } from "@/lib/notify/staff-notice";
import { sendSitePaidConfirmation } from "@/lib/notify/site-paid-confirm";
import type { BillingWrite, SiteCheckoutWrite, StaffPaymentNotice } from "@/lib/billing/types";

export type BillingWebhookDeps = {
  secret: string | null;
  constructEvent: (payload: string, signature: string, secret: string) => Stripe.Event;
  record: (secret: string, write: BillingWrite) => Promise<{ applied: boolean; invite?: boolean }>;
  notify: (notice: StaffPaymentNotice) => Promise<void>;
  /** Sends the app sign-in link after a paid site checkout. Tests omit it. */
  invite?: (email: string) => Promise<void>;
  /** Paid confirmation letter. Defaults to sendSitePaidConfirmation. Tests may mock it. */
  confirmPaid?: (site: SiteCheckoutWrite) => Promise<void>;
  /** Re-check the sold Saturday table. A full table keeps the payment and flags staff. */
  flagNoTime?: (input: { secret: string; email: string; slot: string }) => Promise<boolean>;
  convertHold?: (
    secret: string,
    token: string,
    checkoutSessionId: string | null,
  ) => Promise<{ ok: boolean; result: string; idempotent?: boolean }>;
  expireHold?: (secret: string, checkoutSessionId: string) => Promise<boolean>;
  recordSite?: (secret: string, write: SiteCheckoutWrite) => Promise<{ invite: boolean }>;
  notifyUnseated?: (input: { email: string; slot: string; holdToken: string }) => Promise<void>;
};

export function defaultWebhookDeps(): BillingWebhookDeps {
  return {
    secret: stripeWebhookSecret(),
    constructEvent: (payload, signature, secret) => Stripe.webhooks.constructEvent(payload, signature, secret),
    record: recordBillingEvent,
    notify: notifyStaffOfPayment,
    invite: sendAppInvite,
    confirmPaid: sendSitePaidConfirmation,
    flagNoTime: flagOversoldPayment,
    convertHold: convertSiteSeatHold,
    expireHold: expireSiteSeatHoldCheckout,
    recordSite: recordSiteCheckoutOnly,
    notifyUnseated: mailPaidUnseated,
  };
}

async function mailNoTime(input: { email: string; slot: string }) {
  await sendStaffNotice(
    NO_TIME_SUBJECT,
    noTimeNotice({ email: input.email, name: "", table: input.slot }),
    OWNER_ALERT_EMAIL,
  );
}

async function mailPaidUnseated(input: { email: string; slot: string; holdToken: string }) {
  await sendStaffNotice(
    "Paid seat hold could not be seated",
    [
      { label: "What happened", value: "Payment completed after the hold ended, and that table no longer has a seat." },
      { label: "Email", value: input.email },
      { label: "Table", value: input.slot || "Not chosen" },
      { label: "Hold", value: input.holdToken },
      {
        label: "Next",
        value: "Offer another table or a refund. Do not refund automatically. The payment stays recorded.",
      },
    ],
    OWNER_ALERT_EMAIL,
  );
}

function log(result: string, extra: Record<string, string>) {
  console.error(JSON.stringify({ source: "stripe-webhook", result, ...extra }));
}

function checkoutSession(event: Stripe.Event): Stripe.Checkout.Session | null {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded" &&
    event.type !== "checkout.session.expired"
  ) {
    return null;
  }
  const object = event.data?.object;
  if (!object || typeof object !== "object") return null;
  return object as Stripe.Checkout.Session;
}

function sessionPaid(session: Stripe.Checkout.Session): boolean {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

async function convertHoldIfPresent(
  event: Stripe.Event,
  secret: string,
  deps: BillingWebhookDeps,
): Promise<void> {
  const session = checkoutSession(event);
  if (!session) return;
  const token = session.metadata?.hold_token?.trim() ?? "";
  if (!token) return;
  if (event.type === "checkout.session.completed" && !sessionPaid(session) && session.status !== "complete") return;
  if (event.type === "checkout.session.completed" && session.payment_status === "unpaid") return;
  const convert = deps.convertHold ?? convertSiteSeatHold;
  const converted = await convert(secret, token, session.id);
  if (converted.result === "paid_unseated") {
    const email = session.metadata?.signup_email ?? session.customer_email ?? "";
    const slot = session.metadata?.seat_slot || session.metadata?.preferred_slot || "";
    const notifyUnseated = deps.notifyUnseated ?? mailPaidUnseated;
    try {
      await notifyUnseated({ email, slot, holdToken: token });
    } catch {
      log("paid_unseated_mail_failed", { eventId: event.id, type: event.type });
    }
  }
}

/**
 * Verify the raw body, record the event once, then mail staff.
 * A second delivery of the same event id returns 200 and does not mail again.
 * A mail failure does not change the 200 once the event is recorded.
 */
export async function handleStripeWebhook(request: Request, deps: BillingWebhookDeps): Promise<Response> {
  if (!deps.secret) {
    log("rejected", { reason: "missing_secret" });
    return Response.json({ error: "Webhook is not configured." }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  const payload = await request.text();
  if (!signature || !payload) {
    log("rejected", { reason: "signature" });
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = deps.constructEvent(payload, signature, deps.secret);
  } catch {
    log("rejected", { reason: "signature" });
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  if (event.type === "checkout.session.expired") {
    const session = checkoutSession(event);
    if (session?.id) {
      try {
        const expire = deps.expireHold ?? expireSiteSeatHoldCheckout;
        await expire(deps.secret, session.id);
      } catch (error) {
        log("hold_expire_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
        return Response.json({ error: "Could not release the hold." }, { status: 500 });
      }
    }
    return Response.json({ received: true });
  }

  if (event.type === "checkout.session.async_payment_succeeded") {
    const session = checkoutSession(event);
    const site = session ? siteCheckoutFromSession(session, true) : null;
    if (site && deps.recordSite) {
      try {
        await deps.recordSite(deps.secret, site);
      } catch (error) {
        log("record_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
        return Response.json({ error: "Could not record the event." }, { status: 500 });
      }
    }
    try {
      await convertHoldIfPresent(event, deps.secret, deps);
    } catch (error) {
      log("hold_convert_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
      return Response.json({ error: "Could not convert the hold." }, { status: 500 });
    }
    return Response.json({ received: true });
  }

  const write = billingWriteFromEvent(event);
  if (!write) return Response.json({ received: true });

  let applied = false;
  let sendInvite = false;
  try {
    const recorded = await deps.record(deps.secret, write);
    applied = recorded.applied;
    sendInvite = recorded.invite === true;
  } catch (error) {
    const message = safeBillingMessage(error);
    const reason = message.includes("billing write refused") ? "write_secret" : "record";
    log("record_failed", {
      eventId: event.id,
      type: event.type,
      reason,
      ...(reason === "record" ? { message } : {}),
    });
    return Response.json({ error: "Could not record the event." }, { status: 500 });
  }

  if (applied && write.notice) {
    try {
      await deps.notify(write.notice);
    } catch {
      log("mail_failed", { eventId: event.id, type: event.type });
    }
  }

  if (sendInvite && write.site) {
    if (deps.invite) {
      try {
        await deps.invite(write.site.email);
      } catch (error) {
        log("invite_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
      }
    }
    const confirmPaid = deps.confirmPaid ?? sendSitePaidConfirmation;
    try {
      await confirmPaid(write.site);
    } catch (error) {
      log("confirm_email_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
    }
  }

  if (applied && deps.flagNoTime) {
    const seat = paidSeatFromEvent(event);
    if (seat) {
      try {
        const oversold = await deps.flagNoTime({ secret: deps.secret, email: seat.email, slot: seat.slot });
        if (oversold) await mailNoTime(seat);
      } catch (error) {
        log("no_time_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
      }
    }
  }

  if (event.type === "checkout.session.completed") {
    try {
      await convertHoldIfPresent(event, deps.secret, deps);
    } catch (error) {
      log("hold_convert_failed", { eventId: event.id, type: event.type, message: safeBillingMessage(error) });
      return Response.json({ error: "Could not convert the hold." }, { status: 500 });
    }
  }

  return Response.json({ received: true });
}
