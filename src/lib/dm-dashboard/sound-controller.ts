import type { CueType, SceneCue } from "@/lib/dm-dashboard/cues";
import type { SoundBackend } from "@/lib/dm-dashboard/sound-backend";

export type SoundMapping = {
  type: CueType;
  key: string;
  urls: string[];
};

export type SceneSound = {
  ambience: SceneCue | null;
  music: SceneCue | null;
  oneShots: SceneCue[];
};

const FADE_MS = 2000;

export class SoundController {
  private enabled = false;
  private follow = true;
  private combat = false;
  private previousMusic: string[] | null = null;
  private generation = 0;
  playingAmbience: string | null = null;
  playingMusic: string | null = null;

  constructor(
    private backend: SoundBackend,
    private mappings: SoundMapping[],
    private combatUrls: string[],
  ) {}

  setMappings(mappings: SoundMapping[], combatUrls: string[]): void {
    this.mappings = mappings;
    this.combatUrls = combatUrls;
  }

  setFollow(follow: boolean): void {
    this.follow = follow;
  }

  followsScenes(): boolean {
    return this.follow;
  }

  inCombat(): boolean {
    return this.combat;
  }

  urlsFor(cue: SceneCue | null): string[] {
    if (!cue) return [];
    return this.mappings.find((item) => item.type === cue.type && item.key === cue.key)?.urls ?? [];
  }

  async unlock(): Promise<void> {
    await this.backend.unlock();
  }

  async playScene(scene: SceneSound): Promise<void> {
    await this.unlock();
    this.enabled = true;
    this.combat = false;
    this.previousMusic = null;
    await this.applyScene(scene, FADE_MS);
  }

  async sceneChanged(scene: SceneSound): Promise<void> {
    if (!this.enabled || !this.follow) return;
    this.combat = false;
    this.previousMusic = null;
    this.backend.stopOneShots(FADE_MS);
    this.generation += 1;
    await this.applyScene(scene, FADE_MS);
  }

  async toggleLayer(layer: "ambience" | "music", cue: SceneCue | null): Promise<void> {
    const urls = this.urlsFor(cue);
    if (!cue || urls.length === 0) return;
    await this.unlock();
    this.enabled = true;
    const current = layer === "ambience" ? this.playingAmbience : this.playingMusic;
    if (current === cue.key) {
      await this.backend.stopLayer(layer, FADE_MS);
      if (layer === "ambience") this.playingAmbience = null;
      else this.playingMusic = null;
      return;
    }
    await this.backend.playLoop(layer, urls, FADE_MS);
    if (layer === "ambience") this.playingAmbience = cue.key;
    else {
      this.playingMusic = cue.key;
      this.combat = false;
    }
  }

  async playOneShot(cue: SceneCue): Promise<void> {
    const urls = this.urlsFor(cue);
    if (!urls[0]) return;
    await this.unlock();
    this.enabled = true;
    await this.backend.playOneShot(urls[0]);
  }

  async toggleCombat(): Promise<void> {
    if (!this.combat) {
      if (this.combatUrls.length === 0) return;
      await this.unlock();
      this.enabled = true;
      this.previousMusic = this.playingMusic
        ? this.mappings.find((item) => item.type === "music" && item.key === this.playingMusic)?.urls ?? []
        : [];
      await this.backend.playLoop("music", this.combatUrls, FADE_MS);
      this.combat = true;
      this.playingMusic = "combat";
      return;
    }
    this.combat = false;
    if (this.previousMusic && this.previousMusic.length > 0) {
      await this.backend.playLoop("music", this.previousMusic, FADE_MS);
    } else {
      await this.backend.stopLayer("music", FADE_MS);
      this.playingMusic = null;
    }
    this.previousMusic = null;
  }

  stopAll(): void {
    this.generation += 1;
    this.enabled = false;
    this.combat = false;
    this.previousMusic = null;
    this.playingAmbience = null;
    this.playingMusic = null;
    this.backend.stopAll();
  }

  setVolume(volume: number): void {
    this.backend.setVolume(volume);
  }

  setMuted(muted: boolean): void {
    this.backend.setMuted(muted);
  }

  private async applyScene(scene: SceneSound, fadeMs: number): Promise<void> {
    const generation = this.generation;
    const ambienceUrls = this.urlsFor(scene.ambience);
    const musicUrls = this.urlsFor(scene.music);
    if (scene.ambience && ambienceUrls.length > 0) {
      if (this.playingAmbience !== scene.ambience.key) await this.backend.playLoop("ambience", ambienceUrls, fadeMs);
      if (generation !== this.generation) return;
      this.playingAmbience = scene.ambience.key;
    } else if (this.playingAmbience) {
      await this.backend.stopLayer("ambience", fadeMs);
      if (generation !== this.generation) return;
      this.playingAmbience = null;
    }
    if (scene.music && musicUrls.length > 0) {
      if (this.playingMusic !== scene.music.key) await this.backend.playLoop("music", musicUrls, fadeMs);
      if (generation !== this.generation) return;
      this.playingMusic = scene.music.key;
    } else if (this.playingMusic) {
      await this.backend.stopLayer("music", fadeMs);
      if (generation !== this.generation) return;
      this.playingMusic = null;
    }
  }
}

export function sceneSound(cues: SceneCue[]): SceneSound {
  return {
    ambience: cues.find((cue) => cue.type === "ambience") ?? null,
    music: cues.find((cue) => cue.type === "music") ?? null,
    oneShots: cues.filter((cue) => cue.type === "one-shot"),
  };
}
