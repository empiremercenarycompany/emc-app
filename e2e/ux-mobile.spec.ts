import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("mobile shots of the recruit path", async ({ page }) => {
  const shots: [string, string][] = [
    ["/", "home"],
    ["/character", "character"],
    ["/character/new", "recruitment-papers"],
    ["/work", "work"],
    ["/check-in", "check-in"],
  ];
  for (const [path, name] of shots) {
    await page.goto(path);
    if (path === "/character") {
      const crest = page.locator(".crest").first();
      await expect(crest).toBeVisible();
      const box = await crest.boundingBox();
      const score = await crest.locator(".crest-mod").boundingBox();
      expect(box).not.toBeNull();
      expect(score).not.toBeNull();
      expect(score!.x).toBeGreaterThanOrEqual(box!.x - 1);
      expect(score!.x + score!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
      await page.getByRole("tab", { name: "Actions" }).click();
      await expect(page.getByRole("tabpanel", { name: "Stats" })).toBeHidden();
    }
    await page.screenshot({ path: `e2e/screenshots/ux-390-${name}.png`, fullPage: true });
  }

  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.screenshot({ path: "e2e/screenshots/ux-390-menu.png", fullPage: true });
});

test("Train tabs and the bottom bar stay on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/work");
  const bar = page.locator("nav.tab-bar");
  const train = page.getByRole("navigation", { name: "Train" });
  await expect(bar.getByRole("link")).toHaveCount(5);
  await expect(train.getByRole("link")).toHaveCount(4);
  const barBox = await bar.boundingBox();
  const trainBox = await train.boundingBox();
  expect(barBox).not.toBeNull();
  expect(trainBox).not.toBeNull();
  expect(barBox!.x).toBeGreaterThanOrEqual(0);
  expect(barBox!.x + barBox!.width).toBeLessThanOrEqual(321);
  expect(trainBox!.x).toBeGreaterThanOrEqual(0);
  expect(trainBox!.x + trainBox!.width).toBeLessThanOrEqual(321);
  for (const name of ["Barracks", "Train", "Goals", "World", "Character"]) {
    const tab = bar.getByRole("link", { name });
    const box = await tab.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(321);
  }
  for (const name of ["Work", "Journal", "Check-in", "Library"]) {
    const tab = train.getByRole("link", { name });
    const box = await tab.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(trainBox!.x + trainBox!.width + 1);
  }
  const main = page.locator("main");
  const pad = await main.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom));
  expect(pad).toBeGreaterThan(barBox!.height);
});
