import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { parseNpcs, parsePrepDocx } from "./parse";
import { findNpc, firstPortrait, npcHeading, prepPanelLines, readNpcLabel, scenesForNpc, splitPeople, vaultImagePath, vaultNoteKind } from "./npc-panel";

function docx(paragraphs: string): Uint8Array {
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphs}</w:body>
</w:document>`;
  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>`),
    "word/document.xml": strToU8(document),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`),
  });
}

function p(text: string, style?: string): string {
  const pr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${pr}<w:r><w:t>${text}</w:t></w:r></w:p>`;
}

describe("vault panel sources", () => {
  it("treats a blank image as missing and classifies factions by folder or kind", () => {
    expect(vaultImagePath("", "Look: a grey coat.")).toBeNull();
    expect(vaultImagePath("   ", "See ![[Images/Mara_Venn_portrait.jpg]].")).toBe("Images/Mara_Venn_portrait.jpg");
    expect(vaultImagePath("Images/Mara_Venn_portrait.jpg", "")).toBe("Images/Mara_Venn_portrait.jpg");
    expect(firstPortrait(["", "  ", null, "doc-image"])).toBe("doc-image");
    expect(firstPortrait(["", null])).toBeNull();
    expect(vaultNoteKind("Factions/Watch.md", "faction")).toBe("faction");
    expect(vaultNoteKind("Places/Old_Watch.md", "faction")).toBe("faction");
    expect(vaultNoteKind("Places/Old_House.md", "place")).toBe("place");
    expect(vaultNoteKind("NPCs/Mara_Venn.md", "npc")).toBe("npc");
  });
});

describe("named NPC headings", () => {
  it("reads the role and splits a shared heading", () => {
    expect(npcHeading("Chief Mara Venn (Watch Chief)")).toEqual({ names: ["Chief Mara Venn"], role: "Watch Chief" });
    expect(npcHeading("Watchman Pell Dunmore (& Partner Robin)")).toEqual({
      names: ["Watchman Pell Dunmore", "Partner Robin", "Robin"],
      role: "Partner Robin",
    });
    expect(readNpcLabel("Permanent Voice Anchor (Pell): Low and even.")).toEqual({ key: "voice", rest: "Low and even." });
    expect(splitPeople("Chief Mara Venn, Watchman Pell Dunmore and Robin")).toEqual([
      "Chief Mara Venn",
      "Watchman Pell Dunmore",
      "Robin",
    ]);
  });

  it("reads H3 people under Named NPCs and keeps their labeled lines", () => {
    const bytes = docx(
      [
        p("DM Knowledge", "Heading1"),
        p("Status: LOCKED"),
        p("Episode Flow", "Heading1"),
        p("Scene 1 · The gate", "Heading3"),
        p("Where: The gate. Who: Chief Mara Venn, Watchman Pell Dunmore and Robin. Encounter: None. From: Start. Next: Scene 2. Nova Board: Gate wind. Music: Low brass. One-shots: Gate chain."),
        p("Chief Mara Venn waits with Robin."),
        p("Stat Blocks & NPCs", "Heading1"),
        p("Named NPCs (the watch)", "Heading2"),
        p("Chief Mara Venn (Watch Chief)", "Heading3"),
        p("Look: Grey coat and a brass badge."),
        p("Permanent Voice Anchor: Low and even."),
        p("Character Memory Card:"),
        p("Keeps the gate key on a red cord."),
        p("Core Obsession: The missing wheel."),
        p("Fatal Flaw: Trusts a sealed letter."),
        p("Line He Won't Cross: Will not open the loft."),
        p("Canon Ties: The copper workshop."),
        p("Sample Lines: The gate stays shut."),
        p("Watchman Pell Dunmore (& Partner Robin)", "Heading3"),
        p("Look: Two watch coats."),
        p("Permanent Voice Anchor (Pell): Clipped."),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.npcs.map((npc) => npc.name)).toEqual(["Chief Mara Venn", "Watchman Pell Dunmore"]);
    const chief = result.snapshot.npcs[0];
    expect(chief?.role).toBe("Watch Chief");
    expect(chief?.look).toBe("Grey coat and a brass badge.");
    expect(chief?.voice).toBe("Low and even.");
    expect(chief?.memoryCard).toBe("Keeps the gate key on a red cord.");
    expect(chief?.obsession).toBe("The missing wheel.");
    expect(chief?.flaw).toBe("Trusts a sealed letter.");
    expect(chief?.line).toBe("Will not open the loft.");
    expect(chief?.canonTies).toBe("The copper workshop.");
    expect(chief?.lines).toBe("The gate stays shut.");
    expect(prepPanelLines(chief!).some((line) => line.label === "Manner")).toBe(false);
    expect(findNpc(result.snapshot.npcs, "Robin")?.name).toBe("Watchman Pell Dunmore");
    expect(scenesForNpc(chief!, result.snapshot.scenes).map((scene) => scene.title)).toEqual(["Scene 1 · The gate"]);
    expect(parseNpcs(result.snapshot.tabs.find((tab) => tab.kind === "npcs")?.paragraphs ?? [], [])).toHaveLength(2);
  });
});
