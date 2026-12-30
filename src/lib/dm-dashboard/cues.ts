import { stripLabel } from "@/lib/dm-dashboard/labels";
import type { PrepScene, PrepSnapshot } from "@/lib/dm-dashboard/types";

export type CueType = "ambience" | "music" | "one-shot";

export type SceneCue = {
  type: CueType;
  name: string;
  key: string;
};

export function normalizeCueName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function usableCue(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  if (!text || /^none$/i.test(text)) return null;
  return text;
}

function fieldFromScene(scene: PrepScene, label: string, stored: string | null): string | null {
  if (stored != null) return usableCue(stored);
  for (const paragraph of scene.paragraphs) {
    const found = stripLabel(paragraph.text, [label]);
    if (found) return usableCue(found.rest);
  }
  return null;
}

export function sceneCues(scene: PrepScene): SceneCue[] {
  const cues: SceneCue[] = [];
  const ambience = fieldFromScene(scene, "Nova Board", scene.nova);
  const music = fieldFromScene(scene, "Music", scene.music);
  const oneShots = fieldFromScene(scene, "One-shots", scene.oneShots);
  if (ambience) cues.push({ type: "ambience", name: ambience, key: normalizeCueName(ambience) });
  if (music) cues.push({ type: "music", name: music, key: normalizeCueName(music) });
  if (oneShots) {
    for (const part of oneShots.split(",")) {
      const name = usableCue(part);
      if (name) cues.push({ type: "one-shot", name, key: normalizeCueName(name) });
    }
  }
  return cues;
}

export function snapshotCues(snapshot: PrepSnapshot): SceneCue[] {
  const seen = new Set<string>();
  const cues: SceneCue[] = [];
  for (const scene of snapshot.scenes) {
    for (const cue of sceneCues(scene)) {
      const id = `${cue.type}:${cue.key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      cues.push(cue);
    }
  }
  return cues;
}

export function unmappedCues(cues: SceneCue[], mapped: { type: CueType; key: string }[]): SceneCue[] {
  const have = new Set(mapped.map((item) => `${item.type}:${item.key}`));
  return cues.filter((cue) => !have.has(`${cue.type}:${cue.key}`));
}
