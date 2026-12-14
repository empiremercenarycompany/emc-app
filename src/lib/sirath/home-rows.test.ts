import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sirathHomeCards } from "./home-rows";

const ROOT = path.resolve(__dirname, "../../..");

describe("sirath home cards", () => {
  it("hides both cards until a session or a check-in has something new", () => {
    expect(sirathHomeCards({ hasLastSession: false, sessionLinks: 0, checkinLinks: 0 })).toEqual({
      recap: false,
      check: false,
    });
    expect(sirathHomeCards({ hasLastSession: true, sessionLinks: 0, checkinLinks: 0 })).toEqual({
      recap: true,
      check: false,
    });
    expect(sirathHomeCards({ hasLastSession: false, sessionLinks: 1, checkinLinks: 2 })).toEqual({
      recap: true,
      check: true,
    });
  });

  it("keeps design notes and a dead Pick for me off the player screens", () => {
    const about = readFileSync(path.join(ROOT, "src/app/about/page.tsx"), "utf8");
    expect(about).not.toContain("Nunito");
    expect(about).not.toContain("Corleone");
    expect(about).not.toContain("Garamond");
    const form = readFileSync(path.join(ROOT, "src/components/character-form.tsx"), "utf8");
    expect(form).toContain("step < 4");
    expect(form).not.toContain('role="alert">Pick two different abilities.');
    expect(form).not.toContain('role="alert">Leave a skill open.');
    const home = readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
    expect(home).toContain("isStaff(viewer.role)");
    expect(home).toContain("Open the table");
    const chips = readFileSync(path.join(ROOT, "src/components/sirath/sirath.css"), "utf8");
    expect(chips).toContain("min-height: 2.75rem");
    expect(chips).not.toMatch(/\.sirath-chip \{[^}]*min-height:\s*0/s);
  });
});
