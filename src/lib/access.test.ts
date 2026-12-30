import { describe, expect, it } from "vitest";
import { roleMayOpen } from "./access";

describe("staff routes", () => {
  it("keeps players out of muster, trainer, and notes", () => {
    for (const path of ["/muster", "/trainer", "/notes", "/muster/extra"]) {
      expect(roleMayOpen("player", path)).toBe(false);
      expect(roleMayOpen(null, path)).toBe(false);
    }
    expect(roleMayOpen("player", "/character")).toBe(true);
    expect(roleMayOpen("dm", "/muster")).toBe(true);
    expect(roleMayOpen("dm", "/trainer")).toBe(true);
    expect(roleMayOpen("dm", "/notes")).toBe(true);
    expect(roleMayOpen("curator", "/notes")).toBe(true);
    expect(roleMayOpen("approver", "/trainer")).toBe(true);
    expect(roleMayOpen("approver", "/muster")).toBe(false);
    expect(roleMayOpen("approver", "/notes")).toBe(false);
  });

  it("opens sign-ups for staff", () => {
    for (const role of ["dm", "admin", "curator"] as const) {
      expect(roleMayOpen(role, "/dm/signups")).toBe(true);
      expect(roleMayOpen(role, "/dm/signups/export")).toBe(true);
    }
    for (const role of ["player", "approver"] as const) {
      expect(roleMayOpen(role, "/dm/signups")).toBe(false);
    }
    expect(roleMayOpen(null, "/dm/signups")).toBe(false);
    expect(roleMayOpen("curator", "/dm")).toBe(false);
  });

  it("opens the table screen for the dm and an admin", () => {
    expect(roleMayOpen("dm", "/dm")).toBe(true);
    expect(roleMayOpen("dm", "/dm/extra")).toBe(true);
    expect(roleMayOpen("admin", "/dm")).toBe(true);
    for (const role of ["player", "curator", "approver"] as const) {
      expect(roleMayOpen(role, "/dm")).toBe(false);
    }
    expect(roleMayOpen(null, "/dm")).toBe(false);
    expect(roleMayOpen("player", "/character")).toBe(true);
    expect(roleMayOpen("dm", "/dm/live")).toBe(true);
    expect(roleMayOpen("admin", "/dm/live")).toBe(true);
    expect(roleMayOpen("curator", "/dm/live")).toBe(false);
    expect(roleMayOpen("player", "/dm/live")).toBe(false);
  });

  it("keeps officer sheets to the dm and an admin", () => {
    expect(roleMayOpen("dm", "/dm/characters")).toBe(true);
    expect(roleMayOpen("admin", "/dm/characters")).toBe(true);
    for (const role of ["player", "curator", "approver"] as const) {
      expect(roleMayOpen(role, "/dm/characters")).toBe(false);
    }
    expect(roleMayOpen(null, "/dm/characters")).toBe(false);
  });

  it("keeps session loot review to the dm and an admin", () => {
    expect(roleMayOpen("dm", "/dm/loot")).toBe(true);
    expect(roleMayOpen("admin", "/dm/loot")).toBe(true);
    expect(roleMayOpen("dm", "/dm/loot/export")).toBe(true);
    for (const role of ["player", "curator", "approver"] as const) {
      expect(roleMayOpen(role, "/dm/loot")).toBe(false);
      expect(roleMayOpen(role, "/dm/loot/export")).toBe(false);
    }
    expect(roleMayOpen(null, "/dm/loot")).toBe(false);
  });

  it("lets a signed-in player open a claim code", () => {
    for (const role of ["player", "dm", "admin", "curator", "approver"] as const) {
      expect(roleMayOpen(role, "/claim")).toBe(true);
    }
  });
});
