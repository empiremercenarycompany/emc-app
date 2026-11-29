import type Stripe from "stripe";

/**
 * Stripe Tax Basic. Only the exact string "1" turns this on.
 * Any other value, including unset, returns the same params object Checkout uses today.
 */
export function automaticTaxEnabled(value: string | undefined = process.env.EMC_STRIPE_AUTOMATIC_TAX): boolean {
  return value === "1";
}

/**
 * When tax is on, Checkout calculates tax and collects the billing address it needs.
 * An existing customer also gets customer_update, or Stripe rejects the session.
 * The caller's object is left unchanged.
 */
export function withAutomaticTax<T extends Stripe.Checkout.SessionCreateParams>(params: T): T {
  if (!automaticTaxEnabled()) return params;
  const next: Stripe.Checkout.SessionCreateParams = {
    ...params,
    automatic_tax: { enabled: true },
    billing_address_collection: "required",
  };
  if (params.customer) {
    next.customer_update = { address: "auto", name: "auto" };
  }
  return next as T;
}
