import type Stripe from "stripe";
import { withAutomaticTax } from "@/lib/billing/automatic-tax";
import { WANDERLUST_ADDON } from "@/lib/billing/plans";
import { PriceConfigError, checkoutPlanFromKey, planLookupKey, priceOverride, type CheckoutPlan } from "@/lib/billing/price";
import { isMissingResource, isStripeCheckoutUrl, isStripePortalUrl, portalFailureReason } from "@/lib/billing/stripe";
import { PRODUCT_NAME_MEMBER, PRODUCT_NAME_STANDARD } from "@/lib/rules/public-copy";
import { shieldmateCheckoutCoupon } from "@/lib/rules/shieldmate-coupon";

export type CheckoutSelection = {
  plan: CheckoutPlan;
  lookupKey: string;
  lookupKeys: string[];
  coupon: string | null;
  productName: string;
};

/**
 * Wanderlust is an extra line, never the base plan.
 * shieldmate_20x2 applies only for a confirmed Shieldmate pair, and only when the coupon flag is on.
 * usePromoCode skips that coupon so the customer can enter a code. Default is false.
 * Stripe rejects allow_promotion_codes together with discounts.
 */
export function checkoutSelection(input: {
  plan: string;
  wanderlustRequested: boolean;
  wanderlustEnabled: boolean;
  couponEnabled: boolean;
  pairConfirmed: boolean;
  usePromoCode?: boolean;
}): CheckoutSelection | null {
  const plan = checkoutPlanFromKey(input.plan);
  if (!plan) return null;
  const lookupKeys: string[] = [];
  if (input.wanderlustEnabled && input.wanderlustRequested) lookupKeys.push(WANDERLUST_ADDON);
  const usePromoCode = input.usePromoCode === true;
  const coupon = usePromoCode ? null : (input.couponEnabled ? shieldmateCheckoutCoupon(input.pairConfirmed) : null);
  return {
    plan,
    lookupKey: planLookupKey(plan),
    lookupKeys,
    coupon,
    productName: plan === "member" ? PRODUCT_NAME_MEMBER : PRODUCT_NAME_STANDARD,
  };
}

/** Lookup key first. EMC_STRIPE_PRICE_MEMBER / EMC_STRIPE_PRICE_STANDARD override when set. */
export async function resolvePlanPrice(stripe: Stripe, plan: CheckoutPlan): Promise<string> {
  const override = priceOverride(plan);
  if (override) return override;
  const lookup = planLookupKey(plan);
  const listed = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  const price = listed.data.find((row) => row.lookup_key === lookup && row.active);
  if (!price) throw new PriceConfigError(plan, "missing");
  return price.id;
}

export async function resolveLookupPrices(stripe: Stripe, lookupKeys: string[]): Promise<string[]> {
  const listed = await stripe.prices.list({ lookup_keys: lookupKeys, active: true, limit: 10 });
  return lookupKeys.map((key) => {
    const price = listed.data.find((row) => row.lookup_key === key && row.active);
    if (!price) throw new Error(`No active price for lookup key ${key}`);
    return price.id;
  });
}

export function membershipCheckoutParams(input: {
  selection: CheckoutSelection;
  priceIds: string[];
  userId: string;
  email: string | null;
  customerId: string | null;
  origin: string;
  preferredSlot?: string | null;
  preferredSlot2?: string | null;
  checkoutSlot?: "first" | "second" | null;
  usePromoCode?: boolean;
}): Stripe.Checkout.SessionCreateParams {
  const wanderlust = input.selection.lookupKeys.includes(WANDERLUST_ADDON);
  const usePromoCode = input.usePromoCode === true;
  const coupon = usePromoCode ? null : input.selection.coupon;
  const metadata: Record<string, string> = {
    surface: "app",
    plan: input.selection.lookupKey,
    product_name: input.selection.productName,
    user_id: input.userId,
  };
  if (wanderlust) metadata.wanderlust = "true";
  if (coupon) metadata.coupon = coupon;
  if (input.preferredSlot) metadata.preferred_slot = input.preferredSlot;
  if (input.preferredSlot2) metadata.preferred_slot_2 = input.preferredSlot2;
  if (input.checkoutSlot) metadata.checkout_slot = input.checkoutSlot;

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "subscription",
    client_reference_id: input.userId,
    line_items: input.priceIds.map((price) => ({ price, quantity: 1 })),
    success_url: `${input.origin}/profile?billing=success`,
    cancel_url: `${input.origin}/profile?billing=cancel`,
    metadata,
    subscription_data: { metadata, description: input.selection.productName },
  };
  if (input.customerId) params.customer = input.customerId;
  else if (input.email) params.customer_email = input.email;
  if (coupon) {
    params.discounts = [{ coupon }];
    const months =
      input.selection.plan === "member"
        ? "$40 for your first 2 months, then $60 a month."
        : "$100 for your first 2 months, then $120 a month.";
    params.custom_text = { submit: { message: months } };
  } else {
    params.allow_promotion_codes = true;
    params.payment_method_collection = "if_required";
  }
  if (params.discounts?.length) delete params.allow_promotion_codes;
  return params;
}

export async function buildMembershipCheckout(
  stripe: Stripe,
  input: {
    plan: string;
    wanderlustRequested: boolean;
    wanderlustEnabled: boolean;
    couponEnabled: boolean;
    pairConfirmed: boolean;
    usePromoCode?: boolean;
    userId: string;
    email: string | null;
    customerId: string | null;
    origin: string;
    preferredSlot?: string | null;
    preferredSlot2?: string | null;
    checkoutSlot?: "first" | "second" | null;
  },
): Promise<Stripe.Checkout.SessionCreateParams | null> {
  const selection = checkoutSelection(input);
  if (!selection) return null;
  const basePriceId = await resolvePlanPrice(stripe, selection.plan);
  const extraIds = selection.lookupKeys.length ? await resolveLookupPrices(stripe, selection.lookupKeys) : [];
  return membershipCheckoutParams({
    selection,
    priceIds: [basePriceId, ...extraIds],
    userId: input.userId,
    email: input.email,
    customerId: input.customerId,
    origin: input.origin,
    preferredSlot: input.preferredSlot,
    preferredSlot2: input.preferredSlot2,
    checkoutSlot: input.checkoutSlot,
    usePromoCode: input.usePromoCode,
  });
}

/** Stripe rejects customer_update once the customer id is gone. */
function checkoutParamsWithoutCustomer(
  params: Stripe.Checkout.SessionCreateParams,
): Stripe.Checkout.SessionCreateParams {
  const retry: Stripe.Checkout.SessionCreateParams = { ...params };
  delete retry.customer;
  delete retry.customer_update;
  return retry;
}

/** A deleted customer is retried once without that id. Card data stays on Stripe. */
export async function createHostedCheckout(
  stripe: Stripe,
  params: Stripe.Checkout.SessionCreateParams,
): Promise<Stripe.Checkout.Session> {
  const sessionParams = withAutomaticTax(params);
  try {
    return await stripe.checkout.sessions.create(sessionParams);
  } catch (error) {
    if (!sessionParams.customer || !isMissingResource(error)) throw error;
    return stripe.checkout.sessions.create(checkoutParamsWithoutCustomer(sessionParams));
  }
}

export async function openBillingPortal(
  stripe: Stripe,
  customerId: string,
  returnUrl: string,
): Promise<{ ok: true; url: string } | { ok: false; reason: "not-configured" | "unavailable" }> {
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    if (!isStripePortalUrl(session.url)) return { ok: false, reason: "unavailable" };
    return { ok: true, url: session.url };
  } catch (error) {
    return { ok: false, reason: portalFailureReason(error) };
  }
}

export { isStripeCheckoutUrl };
