"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { actionClient, dbError } from "@/lib/action-client";
import { billingFlags } from "@/lib/billing/flags";
import { loadOwnBilling } from "@/lib/billing/own-billing";
import { syncShieldmateCoupons } from "@/lib/billing/shieldmate-subscription";
import { getStripe, safeBillingMessage } from "@/lib/billing/stripe";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * After a pair is saved, add shieldmate_20x2 to subscriptions that already exist.
 * A 100% discount is skipped inside syncShieldmateCoupons so a comp code stays.
 * A Stripe failure does not undo the pair.
 */
async function attachShieldmateCouponAfterAccept(supabase: SupabaseClient, userId: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !UUID.test(userId)) return;
  try {
    const billing = await loadOwnBilling(supabase);
    const userIds = [userId];
    try {
      const invite = await supabase
        .from("shieldmate_invites")
        .select("host_user_id, guest_user_id")
        .eq("status", "paired")
        .or(`host_user_id.eq.${userId},guest_user_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const host = invite.data?.host_user_id;
      const guest = invite.data?.guest_user_id;
      if (typeof host === "string") userIds.push(host);
      if (typeof guest === "string") userIds.push(guest);
    } catch (caught) {
      console.error(JSON.stringify({ source: "shieldmate-coupon", result: "pair", message: safeBillingMessage(caught) }));
    }
    const known = billing?.subscription?.stripe_subscription_id;
    await syncShieldmateCoupons(stripe, {
      userIds,
      knownSubscriptionIds: known ? [known] : [],
    });
  } catch (caught) {
    console.error(JSON.stringify({ source: "shieldmate-coupon", result: "attach", message: safeBillingMessage(caught) }));
  }
}

export async function createShieldmateInvite(): Promise<ActionResult> {
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const { error: rpcError } = await supabase.rpc("create_shieldmate_invite");
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/profile");
  return { ok: true };
}

export async function acceptShieldmateInvite(formData: FormData): Promise<ActionResult> {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { error: error ?? "Sign in first." };
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "Enter the Shieldmate code." };
  const { error: rpcError } = await supabase.rpc("accept_shieldmate_invite", { p_code: code });
  const message = dbError(rpcError);
  if (message) return { error: message };
  if (billingFlags().coupon) await attachShieldmateCouponAfterAccept(supabase, user.id);
  revalidatePath("/profile");
  return { ok: true };
}
