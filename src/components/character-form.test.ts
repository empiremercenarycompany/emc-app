import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CharacterSheet } from "./character-sheet";
import { CharacterForm } from "./character-form";
import type { CombatInput } from "@/lib/rules/sheet-math";

const species = [
  { id: "human", name: "Human" },
  { id: "elf", name: "Elf" },
  { id: "dwarf", name: "Dwarf" },
];

function html(props: { initialStep: 0 | 1 | 2 | 3 | 4; initialBackgroundId?: string }) {
  return renderToStaticMarkup(createElement(CharacterForm, { species, ...props }));
}

describe("recruitment papers proficiency picks", () => {
  it("asks for three skills or tools when the background feat is Skilled", () => {
    const page = html({ initialStep: 1, initialBackgroundId: "charlatan" });
    expect(page).toContain("Choose three skills or tools.");
    expect(page).toContain("feat-proficiency-picks");
    expect(page).toContain("value=\"skill:athletics\"");
    expect(page).toContain("Thieves");
    expect(page).not.toContain("value=\"skill:deception\"");
    expect(page).not.toContain("value=\"tool:forgery\"");
    expect(page).not.toContain("you have proficiency");
  });

  it("asks a human for one skill and an origin feat from the locked list", () => {
    const page = html({ initialStep: 2, initialBackgroundId: "farmer" });
    expect(page).toContain("species-proficiency-pick");
    expect(page).toContain("Choose one skill.");
    expect(page).toContain("value=\"skill:athletics\"");
    expect(page).not.toContain("value=\"skill:nature\"");
    expect(page).not.toContain("value=\"skill:animal_handling\"");
    expect(page).toContain("Make-Do");
    expect(page).toContain("Rallying Song");
    expect(page).toContain("Savage Attacker");
    expect(page).toContain(">Brawler<");
    expect(page).toContain(">Alert<");
    expect(page).not.toContain("Hard to Drop");
    expect(page).not.toContain("Magic Initiate");
    expect(page).not.toContain("Lucky Streak");
    expect(page).not.toContain("Field Patcher");
  });

  it("shows improvised weapons for Brawler without a picker", () => {
    const page = html({ initialStep: 1, initialBackgroundId: "sailor" });
    expect(page).toContain("Harbour Hand");
    expect(page).toContain(">Brawler<");
    expect(page).toContain("Improvised weapons");
    expect(page).not.toContain("feat-proficiency-picks");
    expect(page).not.toContain("Tavern Brawler");
  });

  it("keeps the papers closed until the extra picks are on the page", () => {
    const page = html({ initialStep: 4, initialBackgroundId: "charlatan" });
    expect(page).toContain("Choose three skills or tools.");
    expect(page).toContain("Choose one skill.");
    expect(page).toContain("Choose an origin feat.");
    expect(page).toContain("Thumb-on-the-Scale");
    expect(page).toContain("disabled");
  });
});

describe("species sign-up slate", () => {
  it("shows the final lines and leaves Huber, Aasimar, and Tiefling off the papers", () => {
    const page = renderToStaticMarkup(
      createElement(CharacterForm, {
        initialStep: 2,
        species: [
          { id: "human", name: "Human" },
          { id: "aasimar", name: "Aasimar" },
          { id: "tiefling", name: "Tiefling" },
          { id: "huber", name: "Huber" },
        ],
      }),
    );
    expect(page).toContain("Seraph");
    expect(page).toContain("Inferni");
    expect(page).toContain("Humans are a prolific people found in every trade and corner of the Empire");
    expect(page).toContain("eyes that catch and throw back the light");
    expect(page).not.toContain("Aasimar");
    expect(page).not.toContain("Tiefling");
    expect(page).not.toContain("Huber");
    expect(page).not.toContain("A rare folk with a faintly radiant");
  });
});

describe("sheet training", () => {
  it("highlights granted skills and lists tools and weapons", () => {
    const sheet = renderToStaticMarkup(
      createElement(CharacterSheet, {
        name: "Recruit",
        classLabel: "Recruit",
        level: 1,
        scores: {
          strength: 8,
          dexterity: 8,
          constitution: 8,
          intelligence: 9,
          wisdom: 9,
          charisma: 8,
        },
        hp: 8,
        skillId: "investigation",
        skillIds: ["investigation", "perception", "athletics", "insight"],
        alsoTrained: ["Calligrapher's supplies", "Lute", "Improvised weapons"],
        features: null,
        inventory: null,
        npcs: null,
        progress: null,
      }),
    );
    expect(sheet).toContain("Athletics");
    expect(sheet).toContain("Insight");
    expect(sheet).toContain("trained-pill");
    expect(sheet).toContain("Also trained: Calligrapher&#x27;s supplies, Lute, Improvised weapons");
    expect(sheet).toContain("Alchemy");
    expect(sheet).toContain("Culture");
  });

  it("shows a level 3 fighter's table numbers", () => {
    const combat: CombatInput = {
      rank: "Recruit",
      className: "Fighter",
      subclassName: null,
      level: 3,
      inducted: true,
      scores: { strength: 16, dexterity: 12, constitution: 8, intelligence: 8, wisdom: 10, charisma: 8 },
      species: "human",
      speciesOption: null,
      originFeat: null,
      humanFeat: null,
      featNames: null,
      backgroundId: "soldier",
      toolId: "dice",
      grantedLanguages: null,
      grantedWeapons: null,
      skillIds: ["athletics", "perception"],
      recordedAttacks: null,
      recordedSpells: null,
      recordedAc: null,
      recordedSpeed: null,
      initiativeExtra: 0,
      initiativeNote: null,
      backgroundBonus: null,
      play: null,
    };
    const sheet = renderToStaticMarkup(
      createElement(CharacterSheet, {
        name: "Example Fighter",
        classLabel: "Recruit · Not yet inducted",
        level: 3,
        scores: combat.scores,
        hp: 5,
        skillId: "athletics",
        combat,
        features: null,
        inventory: null,
        npcs: null,
        progress: null,
      }),
    );
    expect(sheet).toContain("Recruit · Fighter");
    expect(sheet).not.toContain("Not yet inducted");
    expect(sheet).toContain("19 / 19 HP");
    expect(sheet).toContain("3d10");
    expect(sheet).toContain("Passive Perception");
    expect(sheet).toContain("Saving throws");
    expect(sheet).toContain("Unarmed strike");
    expect(sheet.match(/class="weapon-row"/g)?.length).toBe(1);
    expect(sheet).not.toContain(">Dueling<");
    expect(sheet).not.toContain(">Protection<");
    expect(sheet).toContain("Choose 3 weapon masteries");
    expect(sheet).toContain("Second Wind");
    expect(sheet).toContain("Heroic Inspiration");
    expect(sheet).toContain("Death saves");
    expect(sheet).toContain("Gaming set");
    expect(sheet).toContain("30 ft");
  });
});
