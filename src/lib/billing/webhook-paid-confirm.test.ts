import { describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import type { BillingWrite, SiteCheckoutWrite } from "@/lib/billing/types";

const billingWriteFromEvent = vi.fn();

vi.mock("@/lib/billing/normalize", () => ({
  billingWriteFromEvent: (...args: unknown[]) => billingWriteFromEvent(...args),
}));

import { handleStripeWebhook, type BillingWebhookDeps } from "@/lib/billing/webhook";

function siteWrite(): SiteCheckoutWrite {
  return {
    email: "jordan@example.test",
    status: "paid",
    plan: "emc_gym_monthly",
    metadata: { name: "Jordan", seat_slot: "morning", signup_email: "jordan@example.test" },
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    checkoutSessionId: "cs_test_1",
    invite: true,
  };
}

function write(site: SiteCheckoutWrite | null = siteWrite()): BillingWrite {
  return {
    id: "evt_1",
    type: "checkout.session.completed",
    created: 1,
    raw: { id: "evt_1", type: "checkout.session.completed" } as Stripe.Event,
    customer: null,
    subscription: null,
    notice: null,
    site,
  };
}

function makeDeps(opts: { invite: boolean; confirmFails?: boolean }) {
  const confirmPaid = vi.fn(
    async () => {
      if (opts.confirmFails) throw new Error("smtp down");
    },
  );
  const inviteFn = vi.fn(async () => {});
  const deps: BillingWebhookDeps = {
    secret: "whsec_test",
    constructEvent: () => ({ id: "evt_1", type: "checkout.session.completed" }) as Stripe.Event,
    record: async () => ({ applied: true, invite: opts.invite }),
    notify: async () => {},
    invite: inviteFn,
    confirmPaid,
  };
  return { deps, confirmPaid, inviteFn };
}

function request() {
  return new Request("https://example.test/api/stripe-webhook", {
    method: "POST",
    headers: { "stripe-signature": "sig" },
    body: "{}",
  });
}

describe("webhook paid confirmation", () => {
  it("sends the paid letter only when invite is true", async () => {
    billingWriteFromEvent.mockReturnValue(write());
    const first = makeDeps({ invite: true });
    const ok = await handleStripeWebhook(request(), first.deps);
    expect(ok.status).toBe(200);
    expect(first.inviteFn).toHaveBeenCalledWith("jordan@example.test");
    expect(first.confirmPaid).toHaveBeenCalledTimes(1);

    const retry = makeDeps({ invite: false });
    const again = await handleStripeWebhook(request(), retry.deps);
    expect(again.status).toBe(200);
    expect(retry.inviteFn).not.toHaveBeenCalled();
    expect(retry.confirmPaid).not.toHaveBeenCalled();
  });

  it("still returns 200 if the confirmation mail fails", async () => {
    billingWriteFromEvent.mockReturnValue(write());
    const failing = makeDeps({ invite: true, confirmFails: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handleStripeWebhook(request(), failing.deps);
    expect(res.status).toBe(200);
    expect(failing.confirmPaid).toHaveBeenCalled();
  });
});
