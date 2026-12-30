import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { decodeXmlEntities, readDocx } from "./ooxml";
import { parsePrepDocx } from "./parse";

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

describe("xml entities", () => {
  it("decodes standard and numeric entities once", () => {
    expect(decodeXmlEntities("Stat Blocks &amp; NPCs")).toBe("Stat Blocks & NPCs");
    expect(decodeXmlEntities("say &quot;hello&quot; &apos;there&apos;")).toBe(`say "hello" 'there'`);
    expect(decodeXmlEntities("A &amp;quot; B")).toBe("A &quot; B");
    expect(decodeXmlEntities("&#34;&#x26;")).toBe('"&');
    expect(decodeXmlEntities("&nbsp; &#xD800;")).toBe("&nbsp; &#xD800;");
  });

  it("reads decoded text from a Word file", () => {
    const bytes = docx(p("Stat Blocks &amp; NPCs", "Heading1") + p("Mira said &quot;wait&quot;."));
    const raw = readDocx(bytes);
    expect(raw.paragraphs.map((paragraph) => paragraph.text)).toEqual(["Stat Blocks & NPCs", 'Mira said "wait".']);
  });
});

describe("prep sections the review named", () => {
  it("keeps a landing checkpoint on the preceding scene and reads a heading 2 stat block", () => {
    const bytes = docx(
      [
        p("DM Knowledge", "Heading1"),
        p("Status: LOCKED"),
        p("Session date: 2032-01-03"),
        p("Start time: 1:00 PM"),
        p("Loot: Brass key"),
        p("Holder: Piper Vale"),
        p("Sign-off: FLAG 2 reward"),
        p("Suggestion: Offer a thank-you."),
        p("Episode Flow", "Heading1"),
        p("Scene 1 · Gate", "Heading3"),
        p("People in the room: Mira"),
        p("Environment: Copper"),
        p("Landing Checkpoint · 3:20 PM", "Heading3"),
        p("At 3:20 PM the crane repair must have started."),
        p("Scene 2 · Crane", "Heading3"),
        p("People in the room: guard"),
        p("Environment: crane"),
        p("Stat Blocks &amp; NPCs", "Heading1"),
        p("Clockwork guard", "Heading2"),
        p("AC 13, HP 18, Speed 30."),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.scenes).toHaveLength(2);
    expect(result.snapshot.scenes[0]?.paragraphs.some((paragraph) => /crane repair must have started/.test(paragraph.text))).toBe(true);
    expect(result.snapshot.npcs.some((npc) => npc.name === "Clockwork guard" && npc.statBlocks.length > 0)).toBe(true);
    expect(result.snapshot.loot[0]).toEqual({ item: "Brass key", holder: "Piper Vale" });
    expect(result.snapshot.signoffs[0]?.suggestion).toMatch(/thank-you/);
    expect(result.snapshot.tabs.some((tab) => tab.title === "Stat Blocks & NPCs")).toBe(true);
  });

  it("splits soft line breaks and reads Sessions all from the first tab", () => {
    const bytes = docx(
      [
        p("DM Knowledge", "Heading1"),
        `<w:p><w:r><w:t>Status: LOCKED</w:t><w:br/><w:t>Session date: 2032-01-03</w:t><w:br/><w:t>Sessions: all</w:t></w:r></w:p>`,
        p("Episode Flow", "Heading1"),
        p("Scene 1 · Gate", "Heading3"),
        `<w:p><w:r><w:t>Who: Mira Latch</w:t><w:br/><w:t>Encounter: Clockwork guard</w:t><w:br/><w:t>From: the gate</w:t><w:br/><w:t>Next: Scene 2</w:t><w:br/><w:t>Nova Board: Copper Workshop</w:t><w:br/><w:t>Music: Steady gears</w:t><w:br/><w:t>One-shots: Metal latch</w:t></w:r></w:p>`,
        p("People in the room: Mira"),
        p("Environment: Copper"),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.header.sessionsAll).toBe(true);
    expect(result.snapshot.header.sessionDate).toBe("2032-01-03");
    expect(result.snapshot.scenes[0]?.who).toBe("Mira Latch");
    expect(result.snapshot.scenes[0]?.encounter).toBe("Clockwork guard");
    expect(result.snapshot.scenes[0]?.from).toBe("the gate");
    expect(result.snapshot.scenes[0]?.next).toBe("Scene 2");
    expect(result.snapshot.scenes[0]?.nova).toBe("Copper Workshop");
    expect(result.snapshot.scenes[0]?.music).toBe("Steady gears");
    expect(result.snapshot.scenes[0]?.oneShots).toBe("Metal latch");
  });

  it("reads a Google Docs export with a tab label heading and a title heading", () => {
    const bytes = docx(
      [
        p("1 · DM Knowledge", "Heading1"),
        p("Copper Hall", "Heading1"),
        p("Status: LOCKED"),
        p("Session date: 2032-01-03"),
        p("Start time: 1:00 PM"),
        p("Squads: Red Bull Monster Squad"),
        p("2 · Episode Flow", "Heading1"),
        p("Episode Flow · Copper Hall", "Heading1"),
        p("Act I · Briefing", "Heading2"),
        p("Scene 1 · The hall", "Heading3"),
        p("Where: The hall. Who: The captain. Encounter: None (5 min). From: Start of play. Next: Scene 2 · The Office. 🎵 Nova Board: Castle (Briefing Room) Music: Mission planning / tense low strings One-shots: Heavy door slam, parchment rustle"),
        p("The captain waits by the door and does not mention the next room."),
        p("People in the room: The captain"),
        p("Environment: Lamps"),
        p("3 · Stat Blocks & NPCs", "Heading1"),
        p("Stat Blocks & NPCs", "Heading1"),
        p("The captain (briefing)", "Heading2"),
        p("Look: grey coat"),
        p("Voice: low"),
        p("What Actually Happened", "Heading1"),
        p("What Actually Happened · Copper Hall", "Heading1"),
        p("Status: DRAFT"),
      ].join(""),
    );
    const result = parsePrepDocx(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.header.locked).toBe(true);
    expect(result.snapshot.header.status).toBe("LOCKED");
    expect(result.snapshot.header.squads).toEqual(["Red Bull Monster Squad"]);
    expect(result.snapshot.tabs.map((tab) => tab.kind)).toEqual(["knowledge", "flow", "npcs", "history"]);
    expect(result.snapshot.scenes).toHaveLength(1);
    expect(result.snapshot.scenes[0]?.where).toBe("The hall.");
    expect(result.snapshot.scenes[0]?.who).toBe("The captain.");
    expect(result.snapshot.scenes[0]?.encounter).toBe("None (5 min).");
    expect(result.snapshot.scenes[0]?.from).toBe("Start of play.");
    expect(result.snapshot.scenes[0]?.next).toBe("Scene 2 · The Office.");
    expect(result.snapshot.scenes[0]?.nova).toBe("Castle (Briefing Room)");
    expect(result.snapshot.scenes[0]?.music).toBe("Mission planning / tense low strings");
    expect(result.snapshot.scenes[0]?.oneShots).toBe("Heavy door slam, parchment rustle");
    expect(result.snapshot.npcs[0]?.name).toBe("The captain");
  });
});
