import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { parseNpcs, parsePrepDocx } from "./parse";
import { findNpc, firstPortrait, hydrateSnapshotNpcs, npcHeading, prepPanelLines, readNpcLabel, repairNpcHeading, scenesForNpc, splitPeople, vaultImagePath, vaultNoteKind, withWhoCreatures } from "./npc-panel";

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
    expect(npcHeading("Chief Mara Venn (Watch Chief)")).toEqual({ names: ["Chief Mara Venn"], role: "Watch Chief", status: [] });
    expect(npcHeading("Watchman Pell Dunmore (& Partner Robin)")).toEqual({
      names: ["Watchman Pell Dunmore", "Partner Robin", "Robin"],
      role: "Partner Robin",
      status: [],
    });
    expect(npcHeading("Sella Marr (Net-Mender) (PROPOSED)")).toEqual({
      names: ["Sella Marr"],
      role: "Net-Mender",
      status: ["PROPOSED"],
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

describe("tolerant NPC names", () => {
  const npcs = [
    { id: "ilya", name: "Dockmaster Ilya Quen", names: ["Dockmaster Ilya Quen"] },
    { id: "sera", name: "Captain Sera Quill", names: ["Captain Sera Quill"] },
    { id: "wraith", name: "Harbor Wraith", names: ["Harbor Wraith"] },
  ].map((npc) => ({
    ...npc,
    role: null,
    status: [],
    look: null,
    manner: null,
    voice: null,
    backstory: null,
    memoryCard: null,
    obsession: null,
    flaw: null,
    line: null,
    canonTies: null,
    storyRole: null,
    lines: null,
    tonight: null,
    secrets: [],
    portraitImageId: null,
    statBlocks: [],
    paragraphs: [],
  }));

  it("matches case, a leading The, and an unambiguous prefix, suffix, or token subset", () => {
    expect(findNpc(npcs, "dockmaster ilya quen")?.name).toBe("Dockmaster Ilya Quen");
    expect(findNpc(npcs, "The Harbor Wraith")?.name).toBe("Harbor Wraith");
    expect(findNpc(npcs, "Ilya Quen")?.name).toBe("Dockmaster Ilya Quen");
    expect(findNpc(npcs, "Dockmaster Ilya")?.name).toBe("Dockmaster Ilya Quen");
    expect(findNpc(npcs, "Dockmaster Quen")?.name).toBe("Dockmaster Ilya Quen");
    expect(findNpc(npcs, "Sera")?.name).toBe("Captain Sera Quill");
  });

  it("leaves an ambiguous short name unlinked", () => {
    const shared = [
      ...npcs,
      {
        ...npcs[0]!,
        id: "oren",
        name: "Smith Oren Quen",
        names: ["Smith Oren Quen"],
      },
    ];
    expect(findNpc(shared, "Quen")).toBeNull();
    expect(findNpc(shared, "Ilya Quen")?.name).toBe("Dockmaster Ilya Quen");
  });

  it("adds a named foe from Who and links the same name on the NPCs line", () => {
    const bytes = docx(
      [
        p("DM Knowledge", "Heading1"),
        p("Status: LOCKED"),
        p("Episode Flow", "Heading1"),
        p("Scene 5 · The reef", "Heading3"),
        p("Where: The reef. Who: The party, The Tide Maw. Encounter: The Tide Maw. From: Start. Next: End. Nova Board: Surf. Music: Low brass. One-shots: None."),
        p("NPCs: Tide Maw"),
        p("Stat Blocks & NPCs", "Heading1"),
        p("Named NPCs (the reef)", "Heading2"),
        p("Dockmaster Ilya Quen (Harbor Master)", "Heading3"),
        p("Look: Salt coat."),
        p("Permanent Voice Anchor: Slow."),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const hydrated = hydrateSnapshotNpcs(result.snapshot, (paragraphs) => parseNpcs(paragraphs, []));
    expect(hydrated.npcs.map((npc) => npc.name)).toEqual(["Dockmaster Ilya Quen", "The Tide Maw"]);
    expect(findNpc(hydrated.npcs, "Tide Maw")?.name).toBe("The Tide Maw");
    const scene = hydrated.scenes[0];
    expect(scene?.npcs).toEqual(["Tide Maw"]);
    expect(findNpc(hydrated.npcs, scene?.npcs[0] ?? "")?.name).toBe("The Tide Maw");
    expect(scenesForNpc(hydrated.npcs[1]!, hydrated.scenes, hydrated.npcs).map((item) => item.title)).toEqual(["Scene 5 · The reef"]);
    expect(withWhoCreatures(hydrated).npcs).toHaveLength(2);
  });

  it("keeps a trailing status group out of Role, including on an already stored snapshot", () => {
    const bytes = docx(
      [
        p("DM Knowledge", "Heading1"),
        p("Status: LOCKED"),
        p("Episode Flow", "Heading1"),
        p("Scene 1 · The nets", "Heading3"),
        p("Where: The quay. Who: Sella Marr. Encounter: None. From: Start. Next: End. Nova Board: Nets. Music: Low brass. One-shots: None."),
        p("Stat Blocks & NPCs", "Heading1"),
        p("Named NPCs (the quay)", "Heading2"),
        p("Sella Marr (Net-Mender) (PROPOSED)", "Heading3"),
        p("Look: Tarred gloves."),
        p("Permanent Voice Anchor: Bright."),
        p("Hesta Venn (Rope-Walker) (PROPOSED)", "Heading3"),
        p("Look: Bare feet."),
        p("Permanent Voice Anchor: Quiet."),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.npcs.map((npc) => ({ name: npc.name, role: npc.role, status: npc.status }))).toEqual([
      { name: "Sella Marr", role: "Net-Mender", status: ["PROPOSED"] },
      { name: "Hesta Venn", role: "Rope-Walker", status: ["PROPOSED"] },
    ]);
    const stored = {
      ...result.snapshot,
      npcs: result.snapshot.npcs.map((npc) => ({ ...npc, role: `${npc.role}) (PROPOSED`, status: [] })),
    };
    const hydrated = hydrateSnapshotNpcs(stored, (paragraphs) => parseNpcs(paragraphs, []));
    expect(hydrated.npcs.map((npc) => ({ name: npc.name, role: npc.role, status: npc.status }))).toEqual([
      { name: "Sella Marr", role: "Net-Mender", status: ["PROPOSED"] },
      { name: "Hesta Venn", role: "Rope-Walker", status: ["PROPOSED"] },
    ]);
    const repaired = repairNpcHeading({
      ...result.snapshot.npcs[0]!,
      role: "Net-Mender) (PROPOSED",
      status: [],
      paragraphs: [],
    });
    expect(repaired.role).toBe("Net-Mender");
    expect(repaired.status).toEqual(["PROPOSED"]);
  });
});
