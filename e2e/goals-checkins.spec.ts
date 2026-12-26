import { expect, test } from "@playwright/test";

test("first goal shows the sign-up line and saves in three taps", async ({ page }) => {
  await page.goto("/preview/first-goal");
  await expect(page.getByText("Your coach can read your goals. Keep it to habits. No medical details needed.")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Skill and study/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mindfulness/ })).toBeVisible();
  await expect(page.getByText("You told us: Sleep 7 hours. Make it your first goal?")).toBeVisible();
  await page.getByRole("button", { name: "Yes" }).click();
  await page.getByRole("button", { name: /Skill and study/ }).click();
  await page.getByRole("button", { name: "Read 20 minutes on 4 days" }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await page.getByRole("button", { name: "Probably" }).click();
  await expect(page.getByTestId("first-goal-saved")).toContainText("Read 20 minutes on 4 days");
  await expect(page.getByTestId("home-tick")).toContainText("Done.");
});

test("check-in shows the player's goal and no score", async ({ page }) => {
  await page.goto("/preview/check-in?day=2027-01-04");
  await expect(page.getByText("Read 20 minutes on 4 days. How did it go?")).toBeVisible();
  await expect(page.getByRole("group", { name: "Wisdom" }).getByText("No goal here yet")).toBeVisible();
  await expect(page.getByRole("group", { name: "Wisdom" }).getByRole("link", { name: "Set a goal for this area" })).toBeVisible();
  await expect(page.getByText(/This week's mark/)).toHaveCount(0);
  await expect(page.getByText(/mark \d/)).toHaveCount(0);
});

test("check-in fills the workout count from logs already recorded", async ({ page }) => {
  await page.goto("/preview/check-in?day=2027-01-04&logged=3");
  await expect(page.getByText("3 workouts logged this week. This Friday check-in uses that same weekly count. You do not enter the workouts again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "3 or more sessions" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "0 to 1 sessions" })).toHaveAttribute("aria-pressed", "false");
});

test("weekend check-in is closed", async ({ page }) => {
  await page.goto("/preview/check-in?day=2027-01-02");
  await expect(page.getByTestId("checkin-closed")).toContainText("closed Friday at 11:59 PM");
  await expect(page.getByRole("button", { name: "File your check-in" })).toHaveCount(0);
});

test("hall of heroes is empty and still under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/heroes");
  await expect(page.getByText("Your first card arrives with your first workout.")).toBeVisible();
  await expect(page.getByText("More to discover.")).toBeVisible();
  const running = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running").length);
  expect(running).toBe(0);
});

test("muster greys an empty player and can say Sealed", async ({ page }) => {
  await page.goto("/preview/muster");
  const empty = page.getByTestId("roster-empty");
  await expect(empty).toHaveAttribute("aria-disabled", "true");
  await expect(empty).toContainText("Nothing waiting");
  await page.getByRole("button", { name: "Seal all (4)" }).click();
  await expect(page.getByRole("status")).toContainText("Sealed 4");
});

test("I'm here shows only on the session day", async ({ page }) => {
  await page.goto("/preview/im-here?day=2027-01-09");
  await expect(page.getByRole("button", { name: "I'm here" })).toBeVisible();
  await page.goto("/preview/im-here?day=2027-01-08");
  await expect(page.getByRole("button", { name: "I'm here" })).toHaveCount(0);
});
