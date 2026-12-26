import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkinSubmitLocked,
  weeklyCheckinAnswersFromForm,
  weeklyCheckinUnchanged,
} from "./checkin-discord";

const ROOT = path.resolve(__dirname, "../../..");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("weekly check-in discord dedupe", () => {
  it("treats a resubmit with the same stored answers as unchanged", () => {
    const submitted = weeklyCheckinAnswersFromForm(
      form({
        workouts: "3",
        wis: "on",
        int_mark: "on",
        cha: "on",
        note: "",
      }),
    );
    expect(
      weeklyCheckinUnchanged(
        {
          workouts: 3,
          wis: true,
          int_mark: true,
          cha: true,
          wis_na: false,
          int_na: false,
          cha_na: false,
          note: null,
          injury_sub: false,
          bonus_count: 0,
          bonus_activities: null,
        },
        submitted,
      ),
    ).toBe(true);
  });

  it("does not treat a changed workout count as unchanged", () => {
    const submitted = weeklyCheckinAnswersFromForm(form({ workouts: "2", wis: "on", int_mark: "on", cha: "on" }));
    expect(
      weeklyCheckinUnchanged(
        {
          workouts: 3,
          wis: true,
          int_mark: true,
          cha: true,
          wis_na: false,
          int_na: false,
          cha_na: false,
          note: null,
          injury_sub: false,
          bonus_count: 0,
          bonus_activities: null,
        },
        submitted,
      ),
    ).toBe(false);
  });

  it("locks the submit button while saving and after a successful file", () => {
    expect(checkinSubmitLocked({ pending: true, filed: false })).toBe(true);
    expect(checkinSubmitLocked({ pending: false, filed: true })).toBe(true);
    expect(checkinSubmitLocked({ pending: false, filed: false })).toBe(false);
  });

  it("keeps the check-in form locked after submit and skips Discord on an unchanged resubmit", () => {
    const formSource = readFileSync(path.join(ROOT, "src/components/check-in-form.tsx"), "utf8");
    const actionSource = readFileSync(path.join(ROOT, "src/lib/actions/campaign.ts"), "utf8");
    expect(formSource).toContain("checkinSubmitLocked");
    expect(formSource).toContain("disabled={locked || !ready}");
    expect(formSource).toContain("submitLock.current = true");
    expect(actionSource).toContain("weeklyCheckinUnchanged");
    expect(actionSource).toContain("if (!unchangedResubmit) await scheduleDiscordProgress");
    expect(actionSource).not.toMatch(/scheduleDiscordProgress\([^)]*note/);
  });
});
