import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SHIELDMATE_COUPON_ID } from "@/lib/rules/shieldmate-coupon";
import {
  applyShieldmateCoupon,
  discountBlocksShieldmate,
  subscriptionBlocksShieldmate,
  syncShieldmateCoupons,
} from "@/lib/billing/shieldmate-subscription";

const USER = "11111111-1111-4111-8111-111111111111";
const HOST = "22222222-2222-4222-8222-222222222222";

function fullDiscount() {
  return { source: { coupon: { id: "tester_free", percent_off: 100 } } };
}

function stripeFor(subscriptions: Record<string, { status: string; discounts: unknown[] }>) {
  const updates: { id: string; params: Stripe.SubscriptionUpdateParams }[] = [];
  const queries: string[] = [];
  const stripe = {
    subscriptions: {
      retrieve: async (id: string) => {
        const row = subscriptions[id];
        if (!row) {
          const error = new Error(`No such subscription: ${id}`) as Error & { code: string };
          error.code = "resource_missing";
          throw error;
        }
        return row;
      },
      update: async (id: string, params: Stripe.SubscriptionUpdateParams) => {
        updates.push({ id, params });
        return { id };
      },
      search: async ({ query }: { query: string }) => {
        queries.push(query);
        if (query.includes(HOST)) return { data: [{ id: "sub_host" }] };
        return { data: [] };
      },
    },
    coupons: {
      retrieve: async (id: string) => {
        if (id === "coupon_free") return { id, percent_off: 100 };
        if (id === "coupon_half") return { id, percent_off: 50 };
        throw new Error("missing coupon");
      },
    },
  };
  return { stripe: stripe as unknown as Stripe, updates, queries };
}

describe("Shieldmate coupon on an existing subscription", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("treats a 100% coupon as blocking and leaves an unresolved id alone", () => {
    expect(discountBlocksShieldmate(fullDiscount())).toBe(true);
    expect(discountBlocksShieldmate({ coupon: { id: "legacy_free", percent_off: 100 } })).toBe(true);
    expect(discountBlocksShieldmate({ source: { coupon: { id: "half", percent_off: 50 } } })).toBe(false);
    expect(discountBlocksShieldmate({ source: { coupon: { id: SHIELDMATE_COUPON_ID, percent_off: null } } })).toBe(true);
    expect(discountBlocksShieldmate("di_unexpanded")).toBe(true);
    expect(discountBlocksShieldmate({ source: { coupon: "coupon_free" } })).toBe(true);
    expect(subscriptionBlocksShieldmate([])).toBe(false);
    expect(subscriptionBlocksShieldmate([fullDiscount()])).toBe(true);
  });

  it("does not replace a 100% discount", async () => {
    const { stripe, updates } = stripeFor({
      sub_free: { status: "active", discounts: [fullDiscount()] },
    });
    await expect(applyShieldmateCoupon(stripe, "sub_free")).resolves.toBe("skipped");
    expect(updates).toEqual([]);
  });

  it("does not replace a 100% coupon that arrives as an id", async () => {
    const { stripe, updates } = stripeFor({
      sub_free: { status: "active", discounts: [{ source: { coupon: "coupon_free" } }] },
    });
    await expect(applyShieldmateCoupon(stripe, "sub_free")).resolves.toBe("skipped");
    expect(updates).toEqual([]);
  });

  it("does not replace a discount when the coupon cannot be read", async () => {
    const { stripe, updates } = stripeFor({
      sub_opaque: { status: "trialing", discounts: [{ source: { coupon: "coupon_missing" } }] },
    });
    await expect(applyShieldmateCoupon(stripe, "sub_opaque")).resolves.toBe("skipped");
    expect(updates).toEqual([]);
  });

  it("adds shieldmate_20x2 when the subscription has no discount", async () => {
    const { stripe, updates } = stripeFor({
      sub_full: { status: "active", discounts: [] },
    });
    await expect(applyShieldmateCoupon(stripe, "sub_full")).resolves.toBe("applied");
    expect(updates).toEqual([{ id: "sub_full", params: { discounts: [{ coupon: SHIELDMATE_COUPON_ID }] } }]);
  });

  it("adds the pair coupon over a partial percent discount and skips a canceled subscription", async () => {
    const { stripe, updates } = stripeFor({
      sub_half: { status: "past_due", discounts: [{ source: { coupon: "coupon_half" } }] },
      sub_old: { status: "canceled", discounts: [] },
    });
    await expect(applyShieldmateCoupon(stripe, "sub_half")).resolves.toBe("applied");
    await expect(applyShieldmateCoupon(stripe, "sub_old")).resolves.toBe("skipped");
    expect(updates).toEqual([{ id: "sub_half", params: { discounts: [{ coupon: SHIELDMATE_COUPON_ID }] } }]);
  });

  it("skips a known 100% subscription even when search fails, and still updates a full-price one", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { stripe, updates, queries } = stripeFor({
      sub_free: { status: "active", discounts: [fullDiscount()] },
      sub_host: { status: "active", discounts: [] },
    });
    const subs = stripe.subscriptions as unknown as { search: () => Promise<never> };
    subs.search = async () => {
      throw new Error("search down sk_test_secret");
    };
    await syncShieldmateCoupons(stripe, {
      userIds: [USER, "not-a-user"],
      knownSubscriptionIds: ["sub_free"],
    });
    expect(queries).toEqual([]);
    expect(updates).toEqual([]);
    expect(error.mock.calls.flat().join(" ")).not.toContain("sk_test_secret");

    const second = stripeFor({
      sub_free: { status: "active", discounts: [fullDiscount()] },
      sub_host: { status: "active", discounts: [] },
    });
    await syncShieldmateCoupons(second.stripe, {
      userIds: [USER, "not-a-user", HOST],
      knownSubscriptionIds: ["sub_free"],
    });
    expect(second.queries).toEqual([`metadata['user_id']:'${USER}'`, `metadata['user_id']:'${HOST}'`]);
    expect(second.updates).toEqual([{ id: "sub_host", params: { discounts: [{ coupon: SHIELDMATE_COUPON_ID }] } }]);
    expect(second.updates.some((row) => row.id === "sub_free")).toBe(false);
  });
});
