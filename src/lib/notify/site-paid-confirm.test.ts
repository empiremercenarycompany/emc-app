import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteCheckoutWrite } from "@/lib/billing/types";
import { confirmEmailOn, firstName, paidSeatLockedLine, paidSlotLine, renderPaid } from "./site-paid-confirm-letter";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  const close = vi.fn();
  const createTransport = vi.fn(() => ({ sendMail, close }));
  return { sendMail, createTransport };
});

vi.mock("nodemailer", () => ({
  default: { createTransport },
}));

import { recFromSiteCheckout, sendSitePaidConfirmation } from "./site-paid-confirm";

const rec = {
  name: "Jordan Blake",
  company_call_you: "Jordan",
  email: "jordan@example.test",
  preferred_slot: "morning",
  second_choice: "daytime",
  seat_slot: "morning",
};

describe("paid confirmation letter", () => {
  it("fills known fields and drops unknown placeholders", () => {
    expect(firstName(rec)).toBe("Jordan");
    expect(firstName({ name: "Sam Reed" })).toBe("Sam");
    expect(firstName({ email: "x@example.test" })).toBe("Recruit");
    expect(paidSlotLine(rec)).toBe("8 AM to 11 AM");
    expect(paidSlotLine({ seat_slot: "daytime", preferred_slot: "morning" })).toBe("1 to 4 PM");
    expect(paidSlotLine({ seat_slot: "daytime:2027-01-02", preferred_slot: "morning:2027-01-02" })).toBe("1 to 4 PM");
    expect(paidSlotLine({ preferred_slot: "evening:2027-01-09" })).toBe("7 to 10 PM");
    expect(paidSeatLockedLine(rec)).toBe("Your seat in the squad is locked in for 8 AM to 11 AM.");
    expect(paidSeatLockedLine({})).toBe("Your seat in the squad is locked in for the time you chose.");
    const letter = renderPaid(rec);
    expect(letter.subject).toBe("Your enlistment is accepted, Jordan");
    expect(letter.preview).toMatch(/^Your spot is locked in\./);
    expect(letter.text).toContain("Your slot is 8 AM to 11 AM");
    expect(letter.text).toContain("Your seat in the squad is locked in for 8 AM to 11 AM.");
    expect(letter.text.split("Your seat in the squad is locked in").length - 1).toBe(1);
    expect(letter.text).toContain("January 2 or January 9, 2027");
    expect(letter.text).toContain("emc.thegiantdungeonmaster.com");
    expect(letter.text).toContain("jordan@example.test");
    expect(letter.text).toContain("Bring your Shieldmate.");
    expect(letter.text).not.toContain("{");
    expect(letter.text).not.toContain("\u2014");
    expect(letter.text).not.toMatch(/waiver|18\+|Empire Gym|referral|Battle Master|sales tax|Stripe/i);
    expect(letter.text).not.toContain("Staff confirm your Saturday time within 2 days");
    expect(letter.text).not.toContain("Your squad is");
    expect(letter.html).toContain("Your enlistment is accepted");
    expect(letter.html).toContain("Your seat in the squad is locked in for 8 AM to 11 AM.");
    expect(letter.html.split("Your seat in the squad is locked in").length - 1).toBe(1);
    expect(letter.html).not.toContain("Staff confirm your Saturday time within 2 days");
    const bare = renderPaid({ email: "jordan@example.test" });
    expect(bare.text).toContain("Your seat in the squad is locked in for the time you chose.");
    expect(bare.html).toContain("Your seat in the squad is locked in for the time you chose.");
    expect(bare.text.split("Your seat in the squad is locked in").length - 1).toBe(1);
  });
});

describe("paid confirmation send", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    sendMail.mockReset();
    createTransport.mockClear();
  });

  it("stays off unless the flag is exactly 1", () => {
    expect(confirmEmailOn({})).toBe(false);
    expect(confirmEmailOn({ EMC_CONFIRM_EMAIL: "true" })).toBe(false);
    expect(confirmEmailOn({ EMC_CONFIRM_EMAIL: "1" })).toBe(true);
  });

  it("does not open SMTP while the flag is off", async () => {
    delete process.env.EMC_CONFIRM_EMAIL;
    vi.stubEnv("EMC_NOTIFY_SMTP_USER", "empiremercenarycompany@gmail.com");
    vi.stubEnv("EMC_NOTIFY_SMTP_PASSWORD", "test-smtp-secret");
    await sendSitePaidConfirmation(siteWrite());
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("mails the paid letter when the flag is on and keeps the address out of the log", async () => {
    vi.stubEnv("EMC_CONFIRM_EMAIL", "1");
    vi.stubEnv("EMC_NOTIFY_SMTP_USER", "empiremercenarycompany@gmail.com");
    vi.stubEnv("EMC_NOTIFY_SMTP_PASSWORD", "test-smtp-secret");
    sendMail.mockResolvedValue({ messageId: "ok" });
    vi.spyOn(console, "info").mockImplementation(() => {});
    await sendSitePaidConfirmation(siteWrite());
    const message = sendMail.mock.calls[0]?.[0] as { from: string; to: string; subject: string; text: string; html: string; replyTo: string };
    expect(message.from).toBe("Empire Mercenary Company <empiremercenarycompany@gmail.com>");
    expect(message.replyTo).toBe("empiremercenarycompany@gmail.com");
    expect(message.to).toBe("jordan@example.test");
    expect(message.subject).toBe("Your enlistment is accepted, Jordan");
    expect(message.text).toContain("Your spot is locked in.");
    expect(message.html).toContain("Your enlistment is accepted");
    expect(message.text).not.toContain("test-smtp-secret");
    const logged = vi.mocked(console.info).mock.calls.flat().join(" ");
    expect(logged).toBe(JSON.stringify({ status: "sent", kind: "paid" }));
    expect(logged).not.toContain("jordan@example.test");
    expect(logged).not.toContain("test-smtp-secret");
  });

  it("maps checkout metadata onto the letter fields", () => {
    const rec = recFromSiteCheckout(siteWrite({ seat_slot: "evening", company_call_you: "Jo" }));
    expect(rec.seat_slot).toBe("evening");
    expect(rec.company_call_you).toBe("Jo");
    expect(rec.second_choice).toBe("daytime");
    expect(paidSlotLine(rec)).toBe("7 to 10 PM");
  });
});

function siteWrite(extra: Record<string, string> = {}): SiteCheckoutWrite {
  return {
    email: "jordan@example.test",
    status: "paid",
    plan: "emc_gym_monthly",
    metadata: {
      name: "Jordan Blake",
      company_call_you: "Jordan",
      preferred_slot: "morning",
      preferred_slot_2: "daytime",
      seat_slot: "morning",
      signup_email: "jordan@example.test",
      ...extra,
    },
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    checkoutSessionId: "cs_test_1",
    invite: true,
  };
}
