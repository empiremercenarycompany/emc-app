import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ARTIFACTS = "/tmp/emc-sheet-shots";

test("the table sheet keeps vitals, tabs, and an HP drawer", async ({ page }) => {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/character");
  await expect(page.getByRole("button", { name: "HP" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Stats" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Actions" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Spells" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Gear" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Features" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Growth" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Short rest" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Long rest" })).toBeVisible();
  const growthTab = page.getByRole("tab", { name: "Growth" });
  const growthBox = await growthTab.boundingBox();
  expect(growthBox).not.toBeNull();
  expect(growthBox!.x + growthBox!.width).toBeLessThanOrEqual(376);
  await page.setViewportSize({ width: 360, height: 667 });
  const narrowGrowth = await growthTab.boundingBox();
  expect(narrowGrowth).not.toBeNull();
  expect(narrowGrowth!.x + narrowGrowth!.width).toBeLessThanOrEqual(361);
  await page.setViewportSize({ width: 375, height: 812 });
  const chrome = page.locator(".sheet-chrome");
  const chromeBox = await chrome.boundingBox();
  const navBox = await page.locator("nav.tab-bar").boundingBox();
  expect(chromeBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(chromeBox!.height).toBeLessThan(320);
  expect(navBox!.y - (chromeBox!.y + chromeBox!.height)).toBeGreaterThan(80);
  await page.screenshot({ path: `${ARTIFACTS}/character-sheet-mobile-stats.png` });

  await page.getByRole("button", { name: "HP" }).click();
  await expect(page.getByRole("dialog", { name: "HP" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Damage" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Heal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Temp HP" })).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/character-sheet-mobile-hp.png` });
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("tab", { name: "Actions" }).click();
  await expect(page.getByRole("button", { name: /Unarmed strike/ })).toBeVisible();
  await page.getByRole("button", { name: /Unarmed strike/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.screenshot({ path: `${ARTIFACTS}/character-sheet-mobile-actions.png` });

  await page.getByRole("button", { name: "Short rest" }).click();
  await expect(page.getByRole("dialog", { name: "Rest" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  const bar = page.locator("nav.tab-bar");
  const barBox = await bar.boundingBox();
  const drawerPad = await page.locator("main").evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom));
  expect(barBox).not.toBeNull();
  expect(drawerPad).toBeGreaterThan(barBox!.height);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/character");
  await expect(page.getByRole("tab", { name: "Stats" })).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/character-sheet-desktop-stats.png` });
  await page.getByRole("tab", { name: "Actions" }).click();
  await page.screenshot({ path: `${ARTIFACTS}/character-sheet-desktop-actions.png` });
});
