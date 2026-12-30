import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePrepDocx } from "./parse";
import { paceForScene, parseClockMinutes, shiftClockLabel } from "./clock";

const dir = path.join(__dirname, "../../fixtures/dm-dashboard");

function load(name: string) {
  return new Uint8Array(readFileSync(path.join(dir, name)));
}

describe("prep parser", () => {
  it("reads every tab, colors, nesting, links, and missing fields from the legacy fixture", () => {
    const result = parsePrepDocx(load("fictional-prep-legacy.docx"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snap = result.snapshot;
    expect(snap.tabs.map((tab) => tab.kind)).toEqual(["knowledge", "flow", "npcs", "sheet", "history"]);
    expect(snap.header.startTime).toMatch(/1:00 PM/);
    expect(snap.header.squads.join(" ")).toMatch(/Test Squad/);
    expect(snap.scenes).toHaveLength(3);
    expect(snap.scenes[0]?.paragraphs.some((paragraph) => paragraph.listLevel === 3)).toBe(true);
    expect(snap.scenes[0]?.environment).toMatch(/Copper panels/);
    expect(snap.scenes[0]?.people).toMatch(/Mira Latch/);
    expect(snap.scenes[1]?.people).toBeNull();
    expect(snap.warnings.some((warning) => warning.code === "missing-people")).toBe(true);
    expect(snap.warnings.some((warning) => warning.code === "unresolved-link")).toBe(true);
    expect(snap.scenes[0]?.paragraphs.some((paragraph) => paragraph.text.includes("unrecognized paragraph"))).toBe(true);
    expect(snap.npcs.map((npc) => npc.name)).toEqual(["Mira Latch", "Tavi Bell"]);
    expect(snap.npcs[0]?.portraitImageId).toBeTruthy();
    expect(snap.npcs[0]?.secrets.join(" ")).toMatch(/spare wheel/);
    expect(snap.npcs[1]?.look).toBeNull();
    expect(snap.npcs[1]?.voice).toBeNull();
    expect(snap.flags).toHaveLength(2);
    expect(snap.flags[0]?.resolved).toBe(true);
    expect(snap.conflicts.length).toBeGreaterThan(0);
    expect(snap.beats).toHaveLength(3);
    const readAloud = snap.scenes[0]?.paragraphs.find((paragraph) => paragraph.kind === "read-aloud");
    expect(readAloud?.fill).toBe("EAF1FB");
    expect(readAloud?.runs[0]?.font).toBe("Georgia");
    const internal = snap.tabs
      .flatMap((tab) => tab.paragraphs)
      .flatMap((paragraph) => paragraph.runs)
      .find((run) => run.text === "Episode Flow");
    expect(internal?.internalId).toBeTruthy();
  });

  it("reads dashboard-ready labels from the updated fixture", () => {
    const result = parsePrepDocx(load("fictional-prep.docx"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const snap = result.snapshot;
    expect(snap.header.locked).toBe(true);
    expect(snap.header.format).toBe("EMC-PREP-1");
    expect(snap.header.sessionDate).toBe("2032-01-03");
    expect(snap.header.startTime).toBe("1:00 PM");
    expect(snap.scenes[0]?.stableId).toBe("S1");
    expect(snap.scenes[0]?.plannedMinutes).toBe(60);
    expect(snap.scenes[0]?.priority).toMatch(/MUST-HIT/);
    expect(snap.scenes[0]?.trim).toMatch(/latch/i);
    expect(snap.scenes[0]?.checks[0]?.skill).toMatch(/Insight/i);
    expect(snap.scenes[0]?.checks[0]?.dc).toBe("12");
    expect(snap.scenes[0]?.checks[0]?.success).toMatch(/spare key/);
    expect(snap.scenes[0]?.reveals[0]?.kind).toBe("truth");
    expect(snap.scenes[1]?.reveals[0]?.kind).toBe("rumor");
    expect(snap.loot[0]?.holder).toMatch(/Piper Vale/);
    expect(snap.signoffs[0]?.suggestion).toMatch(/thank-you/);
    expect(snap.images.length).toBeGreaterThan(1);
    expect(snap.scenes[2]?.statBlocks.join(" ")).toMatch(/Clockwork guard/);
    expect(snap.scenes[1]?.paragraphs.some((paragraph) => /landing checkpoint/i.test(paragraph.text))).toBe(true);
    expect(snap.scenes[1]?.paragraphs.some((paragraph) => /crane repair must have started/i.test(paragraph.text))).toBe(true);
    expect(snap.tabs.find((tab) => tab.kind === "npcs")?.title).toBe("Stat Blocks & NPCs");
    expect(snap.loot[0]?.item).toMatch(/Brass key/);
  });

  it("rejects a file that is not a Word document", () => {
    const result = parsePrepDocx(new Uint8Array([1, 2, 3, 4]));
    expect(result.ok).toBe(false);
  });
});

describe("clock", () => {
  it("shifts displayed wall clocks by the late start", () => {
    expect(parseClockMinutes("1:00 PM")).toBe(13 * 60);
    expect(shiftClockLabel("3:20 PM", 13 * 60, 13 * 60 + 10)).toBe("3:30 PM");
  });

  it("marks pace from elapsed scene ranges", () => {
    expect(paceForScene(10, { elapsedStart: 0, elapsedEnd: 60, plannedMinutes: 60 })).toBe("on-pace");
    expect(paceForScene(70, { elapsedStart: 0, elapsedEnd: 60, plannedMinutes: 60 })).toBe("behind");
    expect(paceForScene(0, { elapsedStart: 60, elapsedEnd: 120, plannedMinutes: 60 })).toBe("ahead");
  });
});
