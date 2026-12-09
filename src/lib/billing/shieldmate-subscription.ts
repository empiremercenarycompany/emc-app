import type Stripe from "stripe";
import { safeBillingMessage } from "@/lib/billing/stripe";
import { SHIELDMATE_COUPON_ID } from "@/lib/rules/shieldmate-coupon";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Live enough that adding the pair coupon still changes what they pay. */
const ATTACH_STATUSES = new Set(["active", "trialing", "past_due"]);

type CouponShape = { id?: string; percent_off?: number | null };

function readCoupon(discount: unknown): unknown {
  if (!discount || typeof discount !== "object") return null;
  const record = discount as { source?: { coupon?: unknown }; coupon?: unknown };
  if (record.source && typeof record.source === "object" && "coupon" in record.source) {
    return record.source.coupon ?? null;
  }
  return record.coupon ?? null;
}

/**
 * Do not overwrite this discount with shieldmate_20x2.
 * A 100% coupon is a comp. An unexpanded id might be one too, so it is left alone.
 * The pair coupon itself is left alone so its two-month window is not reset.
 */
export function discountBlocksShieldmate(discount: unknown): boolean {
  if (typeof discount === "string") return true;
  if (!discount || typeof discount !== "object") return true;
  const coupon = readCoupon(discount);
  if (typeof coupon === "string") return true;
  if (!coupon || typeof coupon !== "object") return true;
  const shaped = coupon as CouponShape;
  if (shaped.id === SHIELDMATE_COUPON_ID) return true;
  if (shaped.percent_off === 100) return true;
  if (typeof shaped.percent_off !== "number" && typeof shaped.id !== "string") return true;
  return false;
}

export function subscriptionBlocksShieldmate(discounts: readonly unknown[] | null | undefined): boolean {
  return (discounts ?? []).some((discount) => discountBlocksShieldmate(discount));
}

async function withResolvedCoupons(
  stripe: Stripe,
  discounts: ReadonlyArray<string | Stripe.Discount>,
): Promise<unknown[]> {
  const resolved: unknown[] = [];
  for (const discount of discounts) {
    if (typeof discount === "string") {
      resolved.push(discount);
      continue;
    }
    const coupon = readCoupon(discount);
    if (typeof coupon !== "string") {
      resolved.push(discount);
      continue;
    }
    try {
      const loaded = await stripe.coupons.retrieve(coupon);
      resolved.push({ source: { coupon: loaded } });
    } catch {
      resolved.push(discount);
    }
  }
  return resolved;
}

/**
 * Adds shieldmate_20x2 to a subscription that does not already have it.
 * Skips a 100% discount so a comp code is not replaced.
 */
export async function applyShieldmateCoupon(
  stripe: Stripe,
  subscriptionId: string,
): Promise<"applied" | "skipped"> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["discounts.source.coupon"],
  });
  if (!ATTACH_STATUSES.has(subscription.status)) return "skipped";
  const discounts = await withResolvedCoupons(stripe, subscription.discounts ?? []);
  if (subscriptionBlocksShieldmate(discounts)) return "skipped";
  await stripe.subscriptions.update(subscriptionId, {
    discounts: [{ coupon: SHIELDMATE_COUPON_ID }],
  });
  return "applied";
}

/** Looks up app subscriptions by user id, then applies the pair coupon where it is safe. */
export async function syncShieldmateCoupons(
  stripe: Stripe,
  input: { userIds: string[]; knownSubscriptionIds?: string[] },
): Promise<void> {
  const ids = new Set((input.knownSubscriptionIds ?? []).filter((id) => id.trim().length > 0));
  for (const userId of input.userIds) {
    if (!UUID.test(userId)) continue;
    try {
      const found = await stripe.subscriptions.search({
        query: `metadata['user_id']:'${userId}'`,
        limit: 10,
      });
      for (const row of found.data) ids.add(row.id);
    } catch (error) {
      console.error(
        JSON.stringify({ source: "shieldmate-coupon", result: "search", message: safeBillingMessage(error) }),
      );
    }
  }
  for (const id of ids) {
    try {
      await applyShieldmateCoupon(stripe, id);
    } catch (error) {
      console.error(
        JSON.stringify({ source: "shieldmate-coupon", result: "update", message: safeBillingMessage(error) }),
      );
    }
  }
}
