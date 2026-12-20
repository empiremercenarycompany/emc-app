import { describe, expect, it } from "vitest";
import { isPrimaryTabActive, isTrainPath, pathMatches, PRIMARY_TABS, TRAIN_SECTIONS } from "./nav";

describe("bottom bar", () => {
  it("keeps five player tabs and lands Train on Work", () => {
    expect(PRIMARY_TABS.map((tab) => tab.label)).toEqual(["Barracks", "Train", "Missions", "Goals", "Character"]);
    expect(PRIMARY_TABS.find((tab) => tab.label === "Train")?.href).toBe("/work");
    expect(PRIMARY_TABS.map((tab) => tab.label)).not.toContain("Codex");
  });

  it("lights Train on the workout rooms and nowhere else", () => {
    for (const path of ["/work", "/journal", "/check-in", "/library", "/work/extra"]) {
      expect(isTrainPath(path)).toBe(true);
      expect(isPrimaryTabActive("/work", path)).toBe(true);
    }
    expect(isTrainPath("/trainer")).toBe(false);
    expect(isPrimaryTabActive("/work", "/trainer")).toBe(false);
    expect(isPrimaryTabActive("/work", "/")).toBe(false);
    expect(isPrimaryTabActive("/character", "/character/new")).toBe(true);
    expect(isPrimaryTabActive("/", "/")).toBe(true);
    expect(isPrimaryTabActive("/", "/goals")).toBe(false);
    expect(pathMatches("/codex", "/codex")).toBe(true);
  });

  it("names the Train section rooms a phone can switch between", () => {
    expect(TRAIN_SECTIONS.map((item) => item.label)).toEqual(["Work", "Journal", "Check-in", "Library"]);
    expect(TRAIN_SECTIONS.map((item) => item.href)).toEqual(["/work", "/journal", "/check-in", "/library"]);
  });
});
