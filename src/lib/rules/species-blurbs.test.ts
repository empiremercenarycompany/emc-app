import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INFERNI_EYES } from "./pending-names";
import { SPECIES_BLURB, SPECIES_FALLBACK, isSignupSpecies, signupSpecies, speciesBlurb } from "./species-blurbs";

const FINAL_BLURBS: Record<string, string> = {
  human:
    "Humans are a prolific people found in every trade and corner of the Empire; they are known for curiosity, ambition, and a habit of crossing paths with other folk.",
  dwarf:
    "Dwarves are a sturdy mountain people who live for legacy, building works and names meant to outlast them; they mine gold like no one else, not to hoard it but to bargain with, because gold gets dwarves what they want.",
  elf:
    "Elves are a long-lived people who prize propriety and custom; in the Empire, High Elves are often found in government and records, Wood Elves often steward farms, timber, and hunting, and Drow often lead markets, workshops, and merchant collectives.",
  gnome:
    "Gnomes, half halfling and half elf, are tinkerers at heart, the blue-collar tradesfolk of artifice and clockwork, who care about what works and not what's grand.",
  goliath:
    "Goliaths are a tall people of giant blood, able to haul great weights, and many travel as tight-knit family caravans; some settle in cities as laborers, artisans, and smiths, and the Alchemists look down on them.",
  halfling:
    "Halflings are rural folk who split from other humans long ago in small, insular places, from tidy idyllic villages to moonshine-running hill clans; they grew small, stealthy and self-sufficient, and because their tight-knit towns share far more than the wider world does, outsiders call them thieves.",
  orc:
    "Orcs are a strong, fierce people; many serve as marines on Alchemist ships, where most Alchemists treat them very poorly, and after that service they settle where they like, some as guards or hands, and some as scholars, scribes, or artisans.",
  dragonborn:
    "Dragonborn are half-dragons with an elemental core that gives them a dragon's breath; some are born into proud noble houses and knightly orders founded by a dragon, while others are lowborn and make their own way.",
  aasimar:
    "Seraphs are a rare people with a faintly radiant, otherworldly look; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.",
  tiefling:
    "Inferni, each one an Infernus, are a rare people with an otherworldly look and eyes that catch and throw back the light; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.",
};

describe("species sign-up lines", () => {
  it("uses the final lines and no other species", () => {
    expect(SPECIES_BLURB).toEqual(FINAL_BLURBS);
    expect(Object.keys(SPECIES_BLURB)).toEqual([
      "human",
      "dwarf",
      "elf",
      "gnome",
      "goliath",
      "halfling",
      "orc",
      "dragonborn",
      "aasimar",
      "tiefling",
    ]);
    expect(SPECIES_FALLBACK.map((row) => row.id)).toEqual(Object.keys(SPECIES_BLURB));
    expect(SPECIES_FALLBACK.map((row) => row.name)).toEqual([
      "Human",
      "Dwarf",
      "Elf",
      "Gnome",
      "Goliath",
      "Halfling",
      "Orc",
      "Dragonborn",
      "Seraph",
      "Inferni",
    ]);
    expect(speciesBlurb("aasimar")).toBe(FINAL_BLURBS.aasimar);
    expect(speciesBlurb("tiefling")).toContain(INFERNI_EYES);
    expect(speciesBlurb("missing")).toBe("A people the Company can play.");
    expect(isSignupSpecies("human")).toBe(true);
    expect(isSignupSpecies("huber")).toBe(false);
    expect(signupSpecies([{ id: "huber", name: "Huber" }, { id: "elf", name: "Elf" }, { id: "aasimar", name: "Aasimar" }])).toEqual([
      { id: "elf", name: "Elf" },
      { id: "aasimar", name: "Aasimar" },
    ]);
    const joined = Object.values(SPECIES_BLURB).join("\n");
    expect(joined).not.toMatch(/\b(Aasimar|Tiefling|Huber)\b/);
    expect(joined).not.toMatch(/\b(Celestial|Fiendish|heartstring|resonance|magic)\b/i);
  });

  it("stores the same lines on the catalog migration and does not touch characters", () => {
    const sql = readFileSync(
      path.join(__dirname, "../../../supabase/migrations/20261205143000_species_signup_lines.sql"),
      "utf8",
    );
    for (const line of Object.values(FINAL_BLURBS)) {
      expect(sql).toContain(line);
    }
    expect(sql).toContain("when 'aasimar' then 'Seraph'");
    expect(sql).toContain("when 'tiefling' then 'Inferni'");
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).not.toMatch(/update\s+public\.characters/i);
    expect(sql).not.toMatch(/\b(Aasimar|Tiefling)\b/);
  });
});
