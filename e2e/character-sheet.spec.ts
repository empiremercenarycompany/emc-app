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
  await expect(page.getByRole("tab", { name: "Inventory" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Features" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Downtime" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Growth" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rest" })).toBeVisible();
  for (const label of ["Stats", "Actions", "Spells", "Inventory", "Features", "Downtime", "Growth"]) {
    const box = await page.getByRole("tab", { name: label }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  }
  for (const width of [360, 375]) {
    await page.setViewportSize({ width, height: 812 });
    for (const label of ["Stats", "Actions", "Spells", "Inventory", "Features", "Downtime", "Growth"]) {
      const tab = page.getByRole("tab", { name: label });
      await tab.click();
      const overflow = await tab.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      const box = await tab.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  const chrome = page.locator(".sheet-chrome");
  const chromeBox = await chrome.boundingBox();
  const navBox = await page.locator("nav.tab-bar").boundingBox();
  expect(chromeBox).not.toBeNull();
  expect(navBox).not.toBeNull();
  expect(chromeBox!.height).toBeLessThan(220);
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

  await page.getByRole("button", { name: "Rest" }).click();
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
