import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("audit fixes", () => {
  it("gives a recruit a pay button and a lost-link recovery", () => {
    const pay = read("src/app/pay/page.tsx");
    expect(pay).toContain("Pay for my seat");
    expect(pay).toContain("LostCheckoutLink");
    expect(pay).not.toContain("Use the checkout link you were given");
    expect(pay).not.toContain("\u2014");
    const recovery = read("src/components/lost-checkout-link.tsx");
    expect(recovery).toContain("Lost your link?");
    expect(recovery).toContain("Send my link");
  });

  it("previews the no-time email and counts Finalize all", () => {
    const form = read("src/components/staff-payment-form.tsx");
    expect(form).toContain("ConfirmDialog");
    expect(form).toContain("Send this email?");
    expect(form).toContain("noTimeNotice");
    expect(form).toContain('name="confirm" value="yes"');
    expect(form).not.toContain("\u2014");
    const dialog = read("src/components/confirm-dialog.tsx");
    expect(dialog).toContain('role="alertdialog"');
    const finalize = read("src/components/finalize-all-form.tsx");
    expect(finalize).toContain("This will finalize");
    expect(finalize).toContain("Finalize all");
    expect(read("src/app/muster/page.tsx")).toContain("FinalizeAllForm");
    expect(read("src/lib/actions/muster.ts")).toContain('formData.get("confirm")');
    expect(read("src/lib/actions/membership.ts")).toContain("Confirm the email first.");
  });

  it("counts pending holds before it accepts a waitlist", () => {
    const sql = read("supabase/migrations/20261214120000_intake_counts_pending_seats.sql");
    expect(sql).toContain("NOT APPLIED");
    expect(sql).toContain("saturday_slot_open_raw");
    expect(sql).not.toContain("6 - coalesce(v_placed, 0)");
    expect(read("src/lib/actions/staff.ts")).toContain('formData.get("confirm") === "yes"');
    expect(read("src/app/schedule/page.tsx")).toContain("confirmStep");
    expect(read("src/app/schedule/page.tsx")).not.toContain('name="confirm" value="yes"');
  });
});
