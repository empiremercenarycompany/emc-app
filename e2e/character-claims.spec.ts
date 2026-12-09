import { expect, type Page, test } from "@playwright/test";

test("signed-out claim and officer sheets go to sign-in", async ({ page }) => {
  await page.goto("/claim");
  await expect(page).toHaveURL(/\/sign-in\?next=(%2F|\/)claim/);
  await page.goto("/dm/characters");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a dm issues a code, a new player claims it, and a recruit can keep theirs", async ({ page }) => {
  test.skip(process.env.E2E_DEV_LOGIN !== "1", "Start the server with NEXT_PUBLIC_DEV_LOGIN=1 on 127.0.0.1.");

  await signIn(page, "DM");
  await page.goto("/dm");
  await page.getByRole("link", { name: "Officer sheets" }).click();
  await expect(page.getByRole("heading", { name: "Officer sheets" })).toBeVisible();

  const north = page.locator("[data-character='Test Officer North']");
  await north.getByRole("button", { name: /Issue( new)? code/ }).click();
  const code = (await north.getByTestId("claim-code").innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  await expect(north.getByText("Give this code to the player. It works once and lasts 14 days. You will not see it again.")).toBeVisible();

  await signOut(page);
  await signIn(page, "Fresh Player");
  await page.getByRole("link", { name: "Have an officer code from the DM?" }).click();
  await expect(page).toHaveURL(/\/claim$/);
  await page.getByLabel("Code").fill(code.toLowerCase().replace("-", " "));
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("This code is for Test Officer North.")).toBeVisible();
  await page.getByRole("button", { name: "Take this character" }).click();
  await expect(page).toHaveURL(/\/character/);
  await expect(page.getByRole("heading", { name: "Test Officer North" })).toBeVisible();

  await signOut(page);
  await signIn(page, "DM");
  await page.goto("/dm/characters");
  const west = page.locator("[data-character='Test Officer West']");
  await west.getByRole("button", { name: /Issue( new)? code/ }).click();
  const second = (await west.getByTestId("claim-code").innerText()).trim();
  expect(second).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);

  await signOut(page);
  await signIn(page, "Spare Recruit");
  await page.goto("/claim");
  await page.getByLabel("Code").fill(second);
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("You already have Test Recruit Spare.")).toBeVisible();
  await page.getByRole("button", { name: "Keep my character" }).click();
  await expect(page.getByRole("button", { name: "Check code" })).toBeVisible();
  await expect(page.getByText("You already have Test Recruit Spare.")).toHaveCount(0);
  await page.goto("/character");
  await expect(page.getByRole("heading", { name: "Test Recruit Spare" })).toBeVisible();
});

async function signIn(page: Page, label: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForURL("**/character");
}

async function signOut(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}
