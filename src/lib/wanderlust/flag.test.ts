import { describe, expect, it } from "vitest";
import { isWanderlustPath, safeWanderlustPath, wanderlustClosedHtml, wanderlustFixtureWritesAllowed, wanderlustMvpEnabled, wanderlustRequestAllowed, wanderlustUseDatabase } from "@/lib/wanderlust/flag";

describe("wanderlust flag", () => {
  it("stays off unless the exact flag is set", () => {
    expect(wanderlustMvpEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "development", WANDERLUST_MVP_ENABLED: "" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "production", WANDERLUST_MVP_ENABLED: "TRUE" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "production", WANDERLUST_MVP_ENABLED: "yes" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "development", VERCEL_ENV: "production" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "production", WANDERLUST_MVP_ENABLED: "true" })).toBe(true);
    expect(wanderlustMvpEnabled({ NODE_ENV: "development", WANDERLUST_MVP_ENABLED: "1" })).toBe(true);
    expect(wanderlustMvpEnabled({ NODE_ENV: "production", WANDERLUST_MVP_ENABLED: "false" })).toBe(false);
    expect(wanderlustMvpEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(wanderlustUseDatabase({ NODE_ENV: "development" })).toBe(false);
    expect(wanderlustUseDatabase({ NODE_ENV: "test", WANDERLUST_USE_DB: "true" })).toBe(true);
    expect(wanderlustFixtureWritesAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(wanderlustFixtureWritesAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(wanderlustFixtureWritesAllowed({ NODE_ENV: "development", WANDERLUST_USE_DB: "1" })).toBe(false);
  });

  it("matches only the draft routes", () => {
    expect(isWanderlustPath("/wanderlust")).toBe(true);
    expect(isWanderlustPath("/wanderlust/dm")).toBe(true);
    expect(isWanderlustPath("/wanderlust/tables/00000000-0000-4000-8000-0000000000a1")).toBe(true);
    expect(isWanderlustPath("/schedule")).toBe(false);
    expect(isWanderlustPath("/wanderlust-extra")).toBe(false);
    expect(isWanderlustPath("/profile")).toBe(false);
    expect(wanderlustRequestAllowed("/schedule", { NODE_ENV: "production" })).toBe(true);
    expect(wanderlustRequestAllowed("/wanderlust", { NODE_ENV: "production" })).toBe(false);
    expect(wanderlustRequestAllowed("/wanderlust", { NODE_ENV: "production", WANDERLUST_MVP_ENABLED: "true" })).toBe(true);
    const closed = wanderlustClosedHtml();
    expect(closed).toContain("Missing page");
    expect(closed).toContain("That path is not in the Company book.");
    expect(closed).not.toContain("Placeholder");
    expect(closed).not.toContain("Wanderlust");
  });

  it("keeps sample redirects on the draft", () => {
    expect(safeWanderlustPath("/wanderlust/tables/abc")).toBe("/wanderlust/tables/abc");
    expect(safeWanderlustPath("/schedule")).toBe("/wanderlust");
    expect(safeWanderlustPath("//evil.example/wanderlust")).toBe("/wanderlust");
    expect(safeWanderlustPath("/wanderlust/../schedule")).toBe("/wanderlust");
    expect(safeWanderlustPath("https://evil.example/wanderlust")).toBe("/wanderlust");
  });
});
