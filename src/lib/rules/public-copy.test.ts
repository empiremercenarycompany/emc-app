import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { johnChoices } from "@/config/johnChoices";
import {
  AGE_RULE,
  FAQ_COST_COPY,
  GYM_MEMBER_OPTIONS,
  MEMBERSHIP_NUMBER_STAFF,
  PLAN_LABEL_MEMBER,
  PLAN_LABEL_STANDARD,
  PRICE_ONE_LINE,
  SALES_TAX_NOTE,
  SCHEDULE_PRICE_COPY,
  VERIFY_MEMBERSHIP_NOTE,
  confirmationRateLine,
  gamegridLead,
  gamegridWritLine,
  membershipNumberError,
  normalizeMembershipNumber,
} from "./public-copy";

const ROOT = path.resolve(__dirname, "../../..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("public payment and age copy", () => {
  it("uses the schedule payment line and the age rule", () => {
    expect(SCHEDULE_PRICE_COPY.startsWith("Founding Recruit Rate: $120/month")).toBe(true);
    expect(SCHEDULE_PRICE_COPY.indexOf("$120/month")).toBeLessThan(SCHEDULE_PRICE_COPY.indexOf("$60/month"));
    expect(SCHEDULE_PRICE_COPY).toContain("Pay. Your seat is locked when payment completes.");
    expect(SCHEDULE_PRICE_COPY).not.toContain("Staff confirm your Saturday time within 2 days");
    expect(SCHEDULE_PRICE_COPY.endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(PRICE_ONE_LINE).toBe(
      "$120/month with gym membership included. Current Empire members: $60/month. Sales tax may be added at checkout.",
    );
    expect(PRICE_ONE_LINE.indexOf("$120/month")).toBeLessThan(PRICE_ONE_LINE.indexOf("$60/month"));
    expect(FAQ_COST_COPY.endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(FAQ_COST_COPY.indexOf("$120")).toBeLessThan(FAQ_COST_COPY.indexOf("$60"));
    expect(FAQ_COST_COPY).not.toMatch(/shieldmate/i);
    expect(GYM_MEMBER_OPTIONS.map((option) => option.id)).toEqual(["not_yet", "former", "current"]);
    expect(confirmationRateLine("former")).toContain("$120 a month");
    expect(confirmationRateLine("former").endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(confirmationRateLine("not_yet").endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(confirmationRateLine("current")).toContain("$60 a month");
    expect(confirmationRateLine("current").endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(confirmationRateLine(null)).toContain("Staff will confirm which applies");
    expect(confirmationRateLine(null)).not.toContain("confirm your seat");
    expect(confirmationRateLine(null).indexOf("$120")).toBeLessThan(confirmationRateLine(null).indexOf("$60"));
    expect(confirmationRateLine(null).endsWith(SALES_TAX_NOTE)).toBe(true);
    expect(PLAN_LABEL_STANDARD).toBe("Gym included: $120/month. Sales tax may be added at checkout.");
    expect(PLAN_LABEL_MEMBER).toBe("Current Empire member: $60/month. Sales tax may be added at checkout.");
    expect(VERIFY_MEMBERSHIP_NOTE).not.toContain(SALES_TAX_NOTE);
    expect(MEMBERSHIP_NUMBER_STAFF).not.toContain(SALES_TAX_NOTE);
    expect(gamegridLead("gamegrid-writ")).toBe(true);
    expect(gamegridLead("fb-gamegrid")).toBe(true);
    expect(gamegridLead("friend")).toBe(false);
    expect(gamegridWritLine("gamegrid-writ")).toContain("after your first paid month");
    expect(gamegridWritLine("gamegrid-poster")).toContain("after your first paid month");
    expect(gamegridWritLine("friend")).toBeNull();
    expect(SCHEDULE_PRICE_COPY).not.toMatch(/pay on the Empire/i);
    expect(SCHEDULE_PRICE_COPY).not.toMatch(/shieldmate/i);
    expect(AGE_RULE).toContain("16 and up");
    expect(AGE_RULE).toContain("No guardian is needed");
    expect(AGE_RULE).toContain("any Saturday slot, including 7–10 PM");
    expect(AGE_RULE).toContain("If you're 16 or 17, Empire Strength and Fitness may ask you to sign the gym's waiver.");
    expect(AGE_RULE).toContain("Teen nights will not happen unless there is a teen waitlist.");
    expect(AGE_RULE).not.toMatch(/18\+|18 and up|adults-only|adults only/i);
    expect(AGE_RULE).not.toMatch(/Empire Gym/);
    const schedule = read("src/app/schedule/page.tsx");
    const intake = read("src/components/intake-form.tsx");
    expect(schedule).toContain("SCHEDULE_PRICE_COPY");
    expect(schedule).toContain("SATURDAY_TABLE_COPY");
    expect(schedule).not.toContain("AGE_RULE");
    expect(schedule).not.toContain("(18+)");
    const calendar = schedule.slice(schedule.indexOf('title="Company calendar"'));
    const staffAt = calendar.indexOf("isStaff(viewer.role)");
    const cadenceAt = calendar.indexOf("The 14-day cadence is the fallback.");
    const playerAt = calendar.indexOf("{PLAYER_SCHEDULE_NOTE}");
    expect(staffAt).toBeGreaterThan(-1);
    expect(cadenceAt).toBeGreaterThan(staffAt);
    expect(playerAt).toBeGreaterThan(cadenceAt);
    expect(intake).toContain("Which rate is yours?");
    expect(intake).toContain("GYM_MEMBER_OPTIONS");
    expect(intake).toContain("SALES_TAX_NOTE");
    expect(intake).not.toMatch(/shieldmate/i);
    for (const text of [schedule, intake]) {
      expect(text).not.toMatch(/pay on the Empire/i);
      expect(text).not.toMatch(/Empire Gym/i);
      expect(text).not.toMatch(/Scottie/i);
    }
  });

  it("keeps John's open choices at the live defaults", () => {
    const source = read("src/config/johnChoices.ts");
    expect(johnChoices.shieldmateFullSlot).toBe("waitlist");
    expect(johnChoices.confirmationEmailIncludeWaiver).toBe(false);
    expect(johnChoices.termsEffectiveDate).toBe("January 2, 2027");
    expect(johnChoices.faqShowCostQuestion).toBe(false);
    expect(johnChoices.faqShow120).toBe(false);
    expect(johnChoices.faqShowEverySaturday).toBe(false);
    expect(source).toContain('termsEffectiveDate: "January 2, 2027"');
  });

  it("redirects privacy and terms to the public site", () => {
    const config = read("next.config.ts");
    const middleware = read("src/middleware.ts");
    expect(config).toContain('destination: "https://empiremercenarycompany.com/privacy", permanent: true');
    expect(config).toContain('destination: "https://empiremercenarycompany.com/terms", permanent: true');
    expect(middleware).toContain("https://empiremercenarycompany.com${path}");
    expect(middleware).toContain("308");
    const footer = read("src/components/site-footer.tsx");
    expect(footer).toContain('href="/privacy"');
    expect(footer).toContain('href="/terms"');
    expect(footer).toContain("johnChoices.termsEffectiveDate");
  });

  it("uses the armory scene when a player has no portrait", () => {
    const portrait = read("src/components/portrait.tsx");
    expect(portrait).toContain('"/art/header-band-placeholder.jpg"');
    expect(portrait).not.toContain("/portraits/fallback.svg");
  });

  it("strips a leading hash from a membership number and rejects a slash", () => {
    expect(normalizeMembershipNumber("  #4471 ")).toBe("4471");
    expect(membershipNumberError("#4471")).toBeNull();
    expect(membershipNumberError("")).toBeNull();
    expect(membershipNumberError("12")).toBeNull();
    expect(membershipNumberError("4471/2")).toBe("Use the membership number from Empire Strength and Fitness.");
    expect(membershipNumberError("O4471")).toBeNull();
  });
});
