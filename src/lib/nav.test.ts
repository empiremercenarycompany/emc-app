import { describe, expect, it } from "vitest";
import {
  GOALS_SECTIONS,
  isGoalsPath,
  isPrimaryTabActive,
  isTrainPath,
  isWorldPath,
  pathMatches,
  PRIMARY_TABS,
  TRAIN_SECTIONS,
  WORLD_SECTIONS,
} from "./nav";

describe("bottom bar", () => {
  it("keeps five player tabs and lands Train on Work", () => {
    expect(PRIMARY_TABS.map((tab) => tab.label)).toEqual(["Barracks", "Train", "Goals", "World", "Character"]);
    expect(PRIMARY_TABS.find((tab) => tab.label === "Train")?.href).toBe("/work");
    expect(PRIMARY_TABS.find((tab) => tab.label === "Goals")?.href).toBe("/goals");
    expect(PRIMARY_TABS.find((tab) => tab.label === "World")?.href).toBe("/world");
    expect(PRIMARY_TABS.map((tab) => tab.label)).not.toContain("Codex");
    expect(PRIMARY_TABS.map((tab) => tab.label)).not.toContain("Missions");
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
    expect(isPrimaryTabActive("/goals", "/goals")).toBe(true);
    expect(pathMatches("/codex", "/codex")).toBe(true);
  });

  it("lights Goals for personal goals and Missions bookmarks", () => {
    expect(GOALS_SECTIONS.map((item) => item.label)).toEqual(["My Goals", "Missions"]);
    expect(isGoalsPath("/goals")).toBe(true);
    expect(isGoalsPath("/goals/first")).toBe(true);
    expect(isGoalsPath("/missions")).toBe(true);
    expect(isPrimaryTabActive("/goals", "/missions")).toBe(true);
    expect(isPrimaryTabActive("/goals", "/world")).toBe(false);
  });

  it("lights World for Bleakspire, The Sirath, Gazette, and Notices", () => {
    expect(WORLD_SECTIONS.map((item) => item.label)).toEqual(["Bleakspire", "The Sirath", "Gazette"]);
    for (const path of ["/world", "/sirath", "/sirath/entry", "/gazette", "/gazette/issue-1", "/documents"]) {
      expect(isWorldPath(path)).toBe(true);
      expect(isPrimaryTabActive("/world", path)).toBe(true);
    }
    expect(isWorldPath("/goals")).toBe(false);
  });

  it("names the Train section rooms a phone can switch between", () => {
    expect(TRAIN_SECTIONS.map((item) => item.label)).toEqual(["Work", "Journal", "Check-in", "Library"]);
    expect(TRAIN_SECTIONS.map((item) => item.href)).toEqual(["/work", "/journal", "/check-in", "/library"]);
  });
});
