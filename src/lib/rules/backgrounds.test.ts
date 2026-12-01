import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ABILITIES, isValidStartingArray } from "./starting-array";
import { skillLabel } from "./skill-names";
import {
  BACKGROUNDS,
  EXCLUDED_BACKGROUND_IDS,
  backgroundById,
  papersMissing,
  recruitScores,
  shownScore,
} from "./backgrounds";

describe("recruitment backgrounds", () => {
  it("lists the sixteen backgrounds and leaves Magic Initiate out", () => {
    expect(BACKGROUNDS).toHaveLength(16);
    const ids = BACKGROUNDS.map((row) => row.id);
    for (const excluded of EXCLUDED_BACKGROUND_IDS) expect(ids).not.toContain(excluded);
    expect(BACKGROUNDS.every((row) => !/magic initiate/i.test(row.feat))).toBe(true);
    expect(backgroundById("farmer")?.tools).toEqual(["carpenter"]);
    expect(backgroundById("artisan")?.toolChoice).toBe("artisan");
    expect((backgroundById("artisan")?.tools.length ?? 0) > 1).toBe(true);
    expect(backgroundById("noble")?.abilities).toEqual(["intelligence", "wisdom", "charisma"]);
    expect(backgroundById("noble")?.skills).toEqual(["insight", "persuasion"]);
    expect(backgroundById("sailor")?.feat).toBe("Brawler");
    expect(backgroundById("entertainer")?.feat).toBe("Musician");
    expect(backgroundById("laborer")?.feat).toBe("Tough");
    expect(skillLabel("religion")).toBe("Culture");
    expect(skillLabel("arcana")).toBe("Alchemy");
    expect(skillLabel(backgroundById("hermit")?.skills[1] ?? "")).toBe("Culture");
    expect(skillLabel(backgroundById("tinker")?.skills[0] ?? "")).toBe("Alchemy");
    const original = readFileSync(path.join(process.cwd(), "supabase/migrations/20261031130000_recruitment_papers.sql"), "utf8");
    const sql = readFileSync(path.join(process.cwd(), "supabase/migrations/20261201120000_level0_origins.sql"), "utf8");
    const catalog = `${original}\n${sql}`;
    for (const row of BACKGROUNDS) expect(catalog).toContain(`'${row.id}'`);
    for (const id of ["laborer", "hunter", "tinker", "entertainer", "noble", "sailor"]) {
      expect(sql).toContain(`'${id}'`);
    }
    expect(sql).not.toMatch(/'\s*acolyte\s*'/);
  });

  it("fills +1/+1/+1 or +2/+1 only on the background abilities", () => {
    const farmer = backgroundById("farmer")!;
    const even = recruitScores("plus1", farmer.abilities);
    expect(even).toMatchObject({ strength: 9, constitution: 9, wisdom: 9, dexterity: 8 });
    expect(isValidStartingArray(even!)).toBe(true);
    const tilted = recruitScores("plus2", farmer.abilities, "strength", "wisdom");
    expect(tilted).toMatchObject({ strength: 10, wisdom: 9, constitution: 8 });
    expect(isValidStartingArray(tilted!)).toBe(true);
    expect(recruitScores("plus2", farmer.abilities, "strength", "strength")).toBeNull();
    expect(recruitScores("plus2", farmer.abilities, "charisma", "wisdom")).toBeNull();
    const evenRaised = ABILITIES.filter((ability) => even![ability] > 8);
    expect(evenRaised).toHaveLength(3);
    expect(shownScore(null, "strength")).toBe("—");
    expect(shownScore(tilted, "strength")).toBe("10");
    expect(papersMissing({ name: "", species: "", backgroundId: "farmer", scores: null })).toContain("Add your name.");
    expect(papersMissing({ name: "Recruit", species: "human", backgroundId: "farmer", scores: tilted })).toEqual([]);
    expect(
      papersMissing({ name: "Recruit", species: "human", backgroundId: "farmer", scores: null })[0],
    ).toBe("Pick two different abilities.");
  });
});
