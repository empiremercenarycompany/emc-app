import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BAD_DAY_LINE, BAD_DAY_READY, BAD_DAY_WORKOUT } from "./bad-day";

const ROOT = path.resolve(__dirname, "../..");

const WORKOUT =
  "Rough day? Keep it light. Do 10 bodyweight squats, 10 push-ups against a wall or counter, and a 5-minute easy walk. Move at a pace that feels good, and stop if anything hurts. If you're sick or injured, rest instead.";

describe("bad-day minimum workout", () => {
  it("shows the approved minimum workout on Train", () => {
    expect(BAD_DAY_READY).toBe(true);
    expect(BAD_DAY_WORKOUT).toBe(WORKOUT);
    expect(BAD_DAY_LINE).toBe("Showing up small still counts.");

    const source = readFileSync(path.join(ROOT, "src/content/bad-day.ts"), "utf8");
    const work = readFileSync(path.join(ROOT, "src/app/work/page.tsx"), "utf8");
    expect(source).toContain(WORKOUT);
    expect(work).toContain("BAD_DAY_WORKOUT");
    expect(work).toContain("BAD_DAY_READY");
    expect(work).toContain("{BAD_DAY_READY ? <p>{BAD_DAY_WORKOUT}</p> : null}");
  });

  it("keeps placeholder and internal wording out of the player copy", () => {
    const source = readFileSync(path.join(ROOT, "src/content/bad-day.ts"), "utf8");
    const work = readFileSync(path.join(ROOT, "src/app/work/page.tsx"), "utf8");
    const panel = work.slice(work.indexOf('title="Bad day? Do the minimum"'), work.indexOf('title="What do you want to log?"'));
    for (const text of [source, panel, BAD_DAY_WORKOUT, BAD_DAY_LINE]) {
      expect(text).not.toMatch(/\[PLACEHOLDER/i);
      expect(text).not.toMatch(/stand-in/i);
      expect(text).not.toMatch(/\bGaret\b/);
      expect(text).not.toMatch(/\bTODO\b/);
      expect(text).not.toMatch(/until the coach/i);
      expect(text).not.toMatch(/Hidden until/i);
    }
    expect(panel).toContain("BAD_DAY_WORKOUT");
    expect(panel).toContain("BAD_DAY_LINE");
    expect(panel).toContain("The minimum counts as conditioning, toward Constitution.");
    expect(panel).toContain("Log the minimum");
  });
});
