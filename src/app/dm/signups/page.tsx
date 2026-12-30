import { redirect } from "next/navigation";
import { StaffPaymentForm } from "@/components/staff-payment-form";
import { StaffSeatHoldRelease } from "@/components/staff-seat-hold-release";
import { Notice, Page, Panel } from "@/components/ui";
import { needsMembershipVerification, staffCanChooseMember } from "@/lib/billing/price";
import { loadViewer } from "@/lib/company";
import { loadSignups } from "@/lib/signups";
import { PRICE_ONE_LINE } from "@/lib/rules/public-copy";
import { createClient } from "@/lib/supabase/server";
import { isStaff } from "@/lib/types";
import { formatCompanyInstant } from "@/lib/rules/dates";

export const metadata = { title: "Sign-ups" };

export default async function SignupsPage({
  searchParams,
}: {
  searchParams?: Promise<{ table?: string }>;
}) {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!isStaff(viewer.role)) redirect("/");
  const params = searchParams ? await searchParams : {};
  const tableFilter = typeof params.table === "string" ? params.table : "";
  const supabase = await createClient();
  const loaded = supabase ? await loadSignups(supabase) : { rows: [], billing: {}, error: "Sign-ups could not be loaded." };
  const holdsResult = supabase ? await supabase.rpc("staff_site_seat_holds") : { data: [], error: null };
  const holds = Array.isArray(holdsResult.data) ? holdsResult.data : [];
  const rows = loaded.rows.filter((row) => {
    if (tableFilter === "jan2") return /Jan 2/.test(row.tableLabel);
    if (tableFilter === "jan9") return /Jan 9/.test(row.tableLabel);
    if (tableFilter === "unplaced") return !row.tableSquad;
    return true;
  });

  return (
    <Page title="Sign-ups" lede="Accounts and enlist details. Players do not see this page.">
      <p>{PRICE_ONE_LINE}</p>
      <a className="button primary" href="/dm/signups/export">
        Download CSV
      </a>
      <form method="get" action="/dm/signups" className="flex flex-wrap gap-2">
        <button className={tableFilter === "" ? "primary" : "secondary"} name="table" value="" type="submit">
          All
        </button>
        <button className={tableFilter === "jan2" ? "primary" : "secondary"} name="table" value="jan2" type="submit">
          Jan 2
        </button>
        <button className={tableFilter === "jan9" ? "primary" : "secondary"} name="table" value="jan9" type="submit">
          Jan 9
        </button>
        <button className={tableFilter === "unplaced" ? "primary" : "secondary"} name="table" value="unplaced" type="submit">
          Unplaced
        </button>
      </form>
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
      {holds.length > 0 ? (
        <Panel title="Temporary seat holds">
          <p>Active holds and payments that landed after the table filled. Releasing a hold frees the seat. It does not refund a payment.</p>
          <ul>
            {holds.map((hold: { id?: string; email?: string; name?: string; timeslot_id?: string; starts_on?: string; party_size?: number; status?: string; expires_at?: string }) => (
              <li key={hold.id || hold.email}>
                {hold.name || "Recruit"} · {hold.email} · {hold.timeslot_id}:{String(hold.starts_on ?? "").slice(0, 10)} · party {hold.party_size ?? 1} · {hold.status} · expires {hold.expires_at ? formatCompanyInstant(hold.expires_at) : "unknown"}
                {hold.status === "active" && hold.id ? <StaffSeatHoldRelease holdId={hold.id} /> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {loaded.error ? <Notice>{loaded.error}</Notice> : null}
      {!loaded.error && rows.length === 0 ? <p>No accounts yet.</p> : null}
      {rows.map((row) => {
        const billing = loaded.billing[row.userId];
        return (
          <Panel key={row.userId || row.email} title={row.displayName || row.email || "Account"}>
            <p>Requested table: {row.tableLabel || "None"}</p>
            <p>Assigned squad: {row.tableSquad || "Unplaced"}</p>
            <p>Payment: {billing?.membershipVerified ? "Membership verified" : billing ? "Waiting on payment or verification" : "No billing row"}</p>
            <p className="text-mute">Joined {row.joined ? formatCompanyInstant(row.joined) : "Unknown"}</p>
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
