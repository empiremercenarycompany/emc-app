import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MembershipPanel } from "@/components/membership-panel";
import type { OwnBilling } from "@/lib/billing/own-billing";
import { PROMO_INSTEAD_LABEL, PROMO_INSTEAD_NOTE } from "@/lib/rules/shieldmate-copy";

const promoInstead = { label: PROMO_INSTEAD_LABEL, note: PROMO_INSTEAD_NOTE };

function markup(overrides: { promoInstead?: typeof promoInstead | null; billing?: OwnBilling | null; teenWaitlist?: boolean }) {
  return renderToStaticMarkup(
    createElement(MembershipPanel, {
      billing: overrides.billing ?? { customer: null, subscription: null },
      wanderlustEnabled: false,
      gymMember: "not_yet",
      membershipVerified: false,
      membershipNumber: null,
      staffPlan: null,
      ageBand: "18_plus",
      teenWaitlist: overrides.teenWaitlist ?? false,
      hasIntake: true,
      promoInstead: overrides.promoInstead ?? null,
    }),
  );
}

describe("membership pay form promo code", () => {
  it("posts a code choice only on the pay form, and says the $20 off is not applied", () => {
    const page = markup({ promoInstead });
    const form = page.slice(page.indexOf("<form"), page.indexOf("</form>"));
    expect(form).toContain('action="/api/checkout"');
    expect(form).toContain('name="use_promo_code"');
    expect(form).toContain('value="1"');
    expect(form).toContain(PROMO_INSTEAD_LABEL);
    expect(form).toContain(PROMO_INSTEAD_NOTE);
    expect(form).toContain("Pay $120/month");
    expect(PROMO_INSTEAD_NOTE).toBe("The Shieldmate $20 off is not applied when a code is used.");
    expect(PROMO_INSTEAD_LABEL).toBe("I have a promo code instead");
    expect(`${PROMO_INSTEAD_LABEL} ${PROMO_INSTEAD_NOTE}`).not.toMatch(/[—–]/);
    expect(`${PROMO_INSTEAD_LABEL} ${PROMO_INSTEAD_NOTE}`).not.toMatch(/\breferral\b/i);
    expect(`${PROMO_INSTEAD_LABEL} ${PROMO_INSTEAD_NOTE}`).not.toMatch(/refund/i);
  });

  it("hides the code choice when the pair coupon is not available", () => {
    const page = markup({ promoInstead: null });
    expect(page).not.toContain("use_promo_code");
    expect(page).not.toContain(PROMO_INSTEAD_NOTE);
    expect(page).toContain("Pay $120/month");
  });

  it("does not offer a code once a membership is already active, or on the teen waitlist", () => {
    const active: OwnBilling = {
      customer: { stripe_customer_id: "cus_test" },
      subscription: {
        stripe_subscription_id: "sub_test",
        plan_lookup_key: "emc_gym_monthly",
        status: "active",
        current_period_end: null,
        cancel_at_period_end: false,
        wanderlust: false,
      },
    };
    expect(markup({ promoInstead, billing: active })).not.toContain("use_promo_code");
    expect(markup({ promoInstead, teenWaitlist: true })).not.toContain("use_promo_code");
  });
});
