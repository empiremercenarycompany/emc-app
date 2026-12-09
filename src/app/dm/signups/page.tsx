import { redirect } from "next/navigation";
import { StaffPaymentForm } from "@/components/staff-payment-form";
import { Notice, Page, Panel } from "@/components/ui";
import { needsMembershipVerification, staffCanChooseMember } from "@/lib/billing/price";
import { loadViewer } from "@/lib/company";
import { SIGNUP_COLUMNS } from "@/lib/notify/signup-fields";
import { loadSignups } from "@/lib/signups";
import { PRICE_ONE_LINE } from "@/lib/rules/public-copy";
import { createClient } from "@/lib/supabase/server";
import { isStaff } from "@/lib/types";

export const metadata = { title: "Sign-ups" };

export default async function SignupsPage() {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!isStaff(viewer.role)) redirect("/");
  const supabase = await createClient();
  const loaded = supabase ? await loadSignups(supabase) : { rows: [], billing: {}, error: "Sign-ups could not be loaded." };

  return (
    <Page title="Sign-ups" lede="Accounts and enlist details. Players do not see this page.">
      <p>{PRICE_ONE_LINE}</p>
      <a className="button primary" href="/dm/signups/export">
        Download CSV
      </a>
      {loaded.rows.some((row) => row.placementStatus === "No time available") ? (
        <Notice>
          <p>
            No Saturday time for a recruit. The owner is emailed at empiremercenarycompany@gmail.com. Talk to the
            player. This page cannot move the money.
          </p>
          <ul>
            {loaded.rows
              .filter((row) => row.placementStatus === "No time available")
              .map((row) => (
                <li key={row.userId || row.email}>
                  {row.displayName || row.email} · {row.email} · {row.tableLabel || row.trainingSlot || "No table"}
                </li>
              ))}
          </ul>
        </Notice>
      ) : null}
      {loaded.error ? <Notice>{loaded.error}</Notice> : null}
      {!loaded.error && loaded.rows.length === 0 ? <p>No accounts yet.</p> : null}
      {loaded.rows.map((row) => {
        const billing = loaded.billing[row.userId];
        return (
          <Panel key={row.userId || row.email} title={row.displayName || row.email || "Account"}>
            <dl className="signup-fields">
              {SIGNUP_COLUMNS.filter((column) => column.key !== "displayName").map((column) => (
                <div key={column.key} className="contents">
                  <dt>{column.label}</dt>
                  <dd>{row[column.key] || "—"}</dd>
                </div>
              ))}
            </dl>
            {row.userId && billing ? (
              <StaffPaymentForm
                key={`${row.userId}-${billing.membershipVerified}-${billing.staffPlan ?? "standard"}`}
                userId={row.userId}
                membershipNumber={billing.membershipNumber}
                verified={billing.membershipVerified}
                verifiedBy={billing.verifiedBy}
                verifiedAt={billing.verifiedAt}
                canChooseMember={staffCanChooseMember(billing)}
                needsVerify={needsMembershipVerification(billing)}
                staffPlan={billing.staffPlan}
                noTime={row.placementStatus === "No time available"}
                waitlist={billing.waitlist}
                prospectEmail={row.email}
                prospectName={row.displayName}
                prospectTable={row.tableLabel || row.trainingSlot}
              />
            ) : null}
          </Panel>
        );
      })}
    </Page>
  );
}
