import { describe, expect, it } from "vitest";
import type { SoundBackend, SoundLayer } from "./sound-backend";
import { SoundController } from "./sound-controller";

class FakeBackend implements SoundBackend {
  events: string[] = [];
  volume = 0.6;
  muted = false;
  async unlock() {
    this.events.push("unlock");
  }
  async load(url: string) {
    this.events.push(`load ${url}`);
  }
  async playLoop(layer: SoundLayer, urls: string[], fadeMs: number) {
    this.events.push(`loop ${layer} ${urls.join("+")} ${fadeMs}`);
  }
  async stopLayer(layer: SoundLayer, fadeMs: number) {
    this.events.push(`stop ${layer} ${fadeMs}`);
  }
  async playOneShot(url: string) {
    this.events.push(`shot ${url}`);
  }
  stopOneShots(fadeMs: number) {
    this.events.push(`fade shots ${fadeMs}`);
  }
  stopAll() {
    this.events.push("stop all");
  }
  setVolume(volume: number) {
    this.volume = volume;
  }
  setMuted(muted: boolean) {
    this.muted = muted;
  }
}

const mappings = [
  { type: "ambience" as const, key: "copper workshop", urls: ["amb"] },
  { type: "music" as const, key: "steady gears", urls: ["gears"] },
  { type: "music" as const, key: "quiet piano", urls: ["piano"] },
  { type: "one-shot" as const, key: "metal latch", urls: ["latch"] },
];

function scene(music: string) {
  return {
    ambience: { type: "ambience" as const, name: "Copper Workshop", key: "copper workshop" },
    music: { type: "music" as const, name: music, key: music.toLowerCase() },
    oneShots: [{ type: "one-shot" as const, name: "Metal latch", key: "metal latch" }],
  };
}

describe("sound controller", () => {
  it("crossfades a changed music layer and keeps unchanged ambience", async () => {
    const backend = new FakeBackend();
    const controller = new SoundController(backend, mappings, ["combat"]);
    await controller.playScene(scene("Steady gears"));
    backend.events = [];
    await controller.sceneChanged(scene("Quiet piano"));
    expect(backend.events).toContain("fade shots 2000");
    expect(backend.events).toContain("loop music piano 2000");
    expect(backend.events.some((event) => event.startsWith("loop ambience"))).toBe(false);
  });

  it("plays overlapping one-shots, enters combat, and restores music", async () => {
    const backend = new FakeBackend();
    const controller = new SoundController(backend, mappings, ["combat"]);
    await controller.playScene(scene("Steady gears"));
    await controller.playOneShot(scene("Steady gears").oneShots[0]);
    await controller.playOneShot(scene("Steady gears").oneShots[0]);
    await controller.toggleCombat();
    expect(backend.events).toContain("loop music combat 2000");
    await controller.toggleCombat();
    expect(backend.events.filter((event) => event === "loop music gears 2000").length).toBeGreaterThan(1);
  });

  it("stops everything and ignores a later scene follow until play is requested", async () => {
    const backend = new FakeBackend();
    const controller = new SoundController(backend, mappings, ["combat"]);
    await controller.playScene(scene("Steady gears"));
    controller.stopAll();
    backend.events = [];
    await controller.sceneChanged(scene("Quiet piano"));
    expect(backend.events).toEqual([]);
    controller.setVolume(0.2);
    controller.setMuted(true);
    expect(backend.volume).toBe(0.2);
    expect(backend.muted).toBe(true);
  });
});
