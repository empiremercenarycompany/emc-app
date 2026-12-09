import { LostCheckoutLink } from "@/components/lost-checkout-link";
import { Notice, Page } from "@/components/ui";
import { checkoutOffer } from "@/lib/billing/checkout-offer";
import { loadMembershipDecision } from "@/lib/billing/membership";
import { loadOwnBilling } from "@/lib/billing/own-billing";
import { loadViewer } from "@/lib/company";
import { PAYMENT_STEP } from "@/lib/rules/public-copy";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PayPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; canceled?: string; paid?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const viewer = token ? null : await loadViewer();
  let canPayInApp = false;
  if (!token && viewer?.userId) {
    const supabase = await createClient();
    if (supabase) {
      const [billing, decision] = await Promise.all([
        loadOwnBilling(supabase),
        loadMembershipDecision(supabase, viewer.userId),
      ]);
      canPayInApp =
        checkoutOffer({
          hasIntake: decision.hasIntake,
          ageBand: decision.ageBand,
          teenWaitlist: decision.teenWaitlist,
          gymMember: decision.gymMember,
          membershipVerified: decision.membershipVerified,
          membershipNumber: decision.membershipNumber,
          staffPlan: decision.staffPlan,
          subscriptionStatus: billing?.subscription?.status ?? null,
          heldChoice: decision.heldChoice,
        }).state === "pay";
    }
  }

  return (
    <Page title="Checkout" lede={PAYMENT_STEP}>
      {params.canceled === "1" ? <Notice>Checkout was canceled. Nothing was charged.</Notice> : null}
      {params.paid === "1" ? <Notice>Payment received. Check your email for the app link.</Notice> : null}
      <p>If payment is still open, continue. If you already paid, check your email for the app link.</p>
      {token ? (
        <form action="/api/site-checkout" method="post">
          <input type="hidden" name="token" value={token} />
          <p>A parent or guardian can pay at checkout.</p>
          <button className="primary" type="submit">
            Pay for my seat
          </button>
        </form>
      ) : (
        <>
          {canPayInApp ? (
            <form action="/api/checkout" method="post">
              <button className="primary" type="submit">
                Pay for my seat
              </button>
            </form>
          ) : null}
          <LostCheckoutLink />
        </>
      )}
    </Page>
  );
}
