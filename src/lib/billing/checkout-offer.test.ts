import { describe, expect, it } from "vitest";
import { checkoutOffer } from "./checkout-offer";
import type { GymMember } from "@/lib/rules/public-copy";

const open = {
  hasIntake: true,
  ageBand: "18_plus",
  teenWaitlist: false,
  gymMember: "not_yet" as GymMember,
  membershipVerified: false,
  membershipNumber: null,
  staffPlan: null,
  subscriptionStatus: null as string | null,
  heldChoice: "first" as const,
};

describe("checkout offer", () => {
  it("hides pay for a teen, a waitlist, a missing enlistment, and an active membership", () => {
    expect(checkoutOffer({ ...open, ageBand: "under_16" }).state).toBe("closed");
    expect(checkoutOffer({ ...open, teenWaitlist: true }).state).toBe("closed");
    expect(checkoutOffer({ ...open, heldChoice: "waitlist" }).state).toBe("closed");
    expect(checkoutOffer({ ...open, hasIntake: false }).state).toBe("closed");
    expect(checkoutOffer({ ...open, subscriptionStatus: "active" }).state).toBe("subscribed");
    expect(checkoutOffer({ ...open, subscriptionStatus: "canceled" }).state).toBe("pay");
  });

  it("puts the amount on the button, including $60 before staff verify a current member", () => {
    const standard = checkoutOffer(open);
    expect(standard).toEqual({ state: "pay", plan: "standard", button: "Pay $120/month" });
    const member = checkoutOffer({
      ...open,
      gymMember: "current",
      membershipVerified: false,
      membershipNumber: null,
    });
    expect(member).toEqual({ state: "pay", plan: "member", button: "Pay $60/month" });
    const forced = checkoutOffer({
      ...open,
      gymMember: "current",
      membershipVerified: true,
      staffPlan: "standard",
    });
    expect(forced).toEqual({ state: "pay", plan: "standard", button: "Pay $120/month" });
  });
});
