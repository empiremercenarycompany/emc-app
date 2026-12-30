import { afterEach, describe, expect, it, vi } from "vitest";
import { EMC_GYM_MONTHLY, EMC_MONTHLY } from "@/lib/billing/plans";
import {
  buildSiteMetadata,
  isTeenWaitlist,
  siteCheckoutSessionParams,
  siteMetadataFromUnknown,
  sitePlanFor,
  SITE_CHECKOUT_METADATA_KEYS,
} from "@/lib/billing/site-checkout";

describe("site checkout contract", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses $60 for a current member with a blank number and $120 otherwise", () => {
    expect(sitePlanFor("current", null)).toBe("member");
    expect(sitePlanFor("current", "")).toBe("member");
    expect(sitePlanFor("former", null)).toBe("standard");
    expect(sitePlanFor("not_yet", "emc_gym_monthly")).toBe("standard");
    expect(sitePlanFor("former", "emc_monthly")).toBe("member");
  });

  it("blocks the teen waitlist and allows 16–17", () => {
    expect(isTeenWaitlist({ ageGroup: "under_16" })).toBe(true);
    expect(isTeenWaitlist({ teenWaitlist: true })).toBe(true);
    expect(isTeenWaitlist({ teenWaitlist: "true" })).toBe(true);
    expect(isTeenWaitlist({ ageGroup: "age_16_17" })).toBe(false);
    expect(isTeenWaitlist({ ageGroup: "adult" })).toBe(false);
  });

  it("puts the contract metadata on the session and the subscription, with no coupon and no signup id", () => {
    const metadata = buildSiteMetadata({
      email: "Member@example.test",
      gymMember: "current",
      membershipNumber: "",
      ageGroup: "age_16_17",
      preferredSlot: "morning:2027-01-02",
      preferredSlot2: "evening:2027-01-09",
      checkoutSlot: "second",
      signupSrc: "fb-gamegrid",
      writNumber: "GG-12",
      heardFrom: "Game Grid writ",
      joiningWithFriend: "no",
      friendName: "",
      invitedBy: "",
      waitlistFor: "",
      holdToken: "hld_keep_me",
      startsOn: "2027-01-02",
      seatSlot: "daytime:2027-01-02",
    });
    expect(metadata.signup_email).toBe("member@example.test");
    expect(metadata.preferred_slot).toBe("morning:2027-01-02");
    expect(metadata.preferred_slot_2).toBe("evening:2027-01-09");
    expect(metadata.checkout_slot).toBe("second");
    expect(metadata.hold_token).toBe("hld_keep_me");
    expect(metadata.starts_on).toBe("2027-01-02");
    expect(metadata.seat_slot).toBe("daytime:2027-01-02");
    const readBack = siteMetadataFromUnknown({
      ...metadata,
      signup_id: "should-drop",
      hold_token: "hld_keep_me",
      starts_on: "2027-01-02",
      seat_slot: "evening:2027-01-09",
    });
    expect(readBack.hold_token).toBe("hld_keep_me");
    expect(readBack.starts_on).toBe("2027-01-02");
    expect(readBack.seat_slot).toBe("evening:2027-01-09");
    expect(readBack).not.toHaveProperty("signup_id");
    expect(metadata.plan).toBe(EMC_MONTHLY);
    expect(metadata.surface).toBe("site");
    expect(Object.keys(metadata).sort()).toEqual([...SITE_CHECKOUT_METADATA_KEYS].sort());
    expect(metadata).not.toHaveProperty("signup_id");
    const params = siteCheckoutSessionParams({
      metadata,
      priceId: "price_member",
      origin: "https://emc.example",
      resumeToken: "opaque-token",
    });
    expect(params.mode).toBe("subscription");
    expect(params.customer_email).toBe("member@example.test");
    expect(params.metadata).toBe(params.subscription_data.metadata);
    expect(params).not.toHaveProperty("discounts");
    expect(params.allow_promotion_codes).toBe(true);
    expect(params.payment_method_collection).toBe("if_required");
    expect(JSON.stringify(params)).not.toContain("shieldmate");
    expect(JSON.stringify(params)).not.toContain("signup_id");
    expect(params.cancel_url).toContain("/pay?token=opaque-token");
    expect(params.cancel_url).not.toContain("example.test");
    expect(params.success_url).not.toContain("example.test");
    const standard = buildSiteMetadata({ email: "guest@example.test", gymMember: "not_yet" });
    expect(standard.plan).toBe(EMC_GYM_MONTHLY);
    expect(params).not.toHaveProperty("automatic_tax");
    expect(params).not.toHaveProperty("billing_address_collection");
    expect(params).not.toHaveProperty("customer_update");
  });

  it("adds automatic tax only when EMC_STRIPE_AUTOMATIC_TAX is exactly 1", () => {
    const metadata = buildSiteMetadata({ email: "member@example.test", gymMember: "not_yet" });
    const input = {
      metadata,
      priceId: "price_standard",
      origin: "https://emc.example",
      resumeToken: "opaque-token",
    };
    vi.stubEnv("EMC_STRIPE_AUTOMATIC_TAX", "true");
    const off = siteCheckoutSessionParams(input);
    expect(off).not.toHaveProperty("automatic_tax");
    expect(off).not.toHaveProperty("billing_address_collection");
    expect(off).not.toHaveProperty("customer_update");
    expect(off.customer_email).toBe("member@example.test");
    vi.stubEnv("EMC_STRIPE_AUTOMATIC_TAX", "1");
    const on = siteCheckoutSessionParams(input);
    expect(on.automatic_tax).toEqual({ enabled: true });
    expect(on.billing_address_collection).toBe("required");
    expect(on).not.toHaveProperty("customer_update");
    expect(on.customer_email).toBe(off.customer_email);
    expect(on.success_url).toBe(off.success_url);
    expect(on.cancel_url).toBe(off.cancel_url);
    expect(on.metadata).toBe(on.subscription_data.metadata);
    expect(on.line_items).toEqual(off.line_items);
    expect(on).not.toHaveProperty("discounts");
    expect(off).not.toHaveProperty("discounts");
    expect(off.allow_promotion_codes).toBe(true);
    expect(on.allow_promotion_codes).toBe(true);
    expect(off.payment_method_collection).toBe("if_required");
    expect(on.payment_method_collection).toBe("if_required");
  });
});
