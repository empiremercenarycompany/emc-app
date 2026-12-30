import { describe, expect, it } from "vitest";
import { normalizeCueName, sceneCues, unmappedCues } from "./cues";
import type { PrepScene } from "./types";

function scene(partial: Partial<PrepScene>): PrepScene {
  return {
    id: "s1",
    stableId: "S1",
    title: "Scene 1",
    act: null,
    plannedMinutes: null,
    elapsedStart: null,
    elapsedEnd: null,
    clockLabel: null,
    priority: null,
    trim: null,
    where: null,
    who: null,
    encounter: null,
    from: null,
    next: null,
    nova: null,
    music: null,
    oneShots: null,
    environment: null,
    people: null,
    npcs: [],
    statBlocks: [],
    maps: [],
    handouts: [],
    imageIds: [],
    checks: [],
    reveals: [],
    paragraphs: [],
    timingIssue: null,
    ...partial,
  };
}

describe("scene sound cues", () => {
  it("keeps a music line whole and splits one-shots on commas", () => {
    const cues = sceneCues(
      scene({
        nova: "Workshop (Quiet Evening)",
        music: "Calm strings / low piano",
        oneShots: "Door slam, page turn, small bell",
      }),
    );
    expect(cues.map((cue) => cue.name)).toEqual([
      "Workshop (Quiet Evening)",
      "Calm strings / low piano",
      "Door slam",
      "page turn",
      "small bell",
    ]);
  });

  it("creates no cue for a missing line or None", () => {
    expect(sceneCues(scene({ nova: "None", music: "  ", oneShots: null }))).toEqual([]);
  });

  it("reads cue lines from a previously stored scene when fields are empty", () => {
    const cues = sceneCues(
      scene({
        paragraphs: [
          {
            id: "p1",
            text: "🎵 Nova Board: Copper Workshop",
            style: null,
            heading: null,
            fill: null,
            border: null,
            indentPt: null,
            listLevel: null,
            kind: "body",
            label: null,
            runs: [],
            imageIds: [],
            bookmark: null,
          },
          {
            id: "p2",
            text: "Music: Steady gears",
            style: null,
            heading: null,
            fill: null,
            border: null,
            indentPt: null,
            listLevel: null,
            kind: "body",
            label: null,
            runs: [],
            imageIds: [],
            bookmark: null,
          },
        ],
      }),
    );
    expect(cues.map((cue) => `${cue.type}:${cue.key}`)).toEqual(["ambience:copper workshop", "music:steady gears"]);
  });

  it("normalizes cue names and reports unmapped cues", () => {
    expect(normalizeCueName("  Steady   Gears ")).toBe("steady gears");
    const cues = sceneCues(scene({ music: "Steady gears", oneShots: "Metal latch" }));
    expect(unmappedCues(cues, [{ type: "music", key: "steady gears" }]).map((cue) => cue.name)).toEqual(["Metal latch"]);
  });
});
