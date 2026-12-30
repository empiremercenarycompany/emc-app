export type SoundLayer = "ambience" | "music";

/** Playback boundary. A later Syrinscape backend can implement this without changing the dashboard. */
export type SoundBackend = {
  unlock(): Promise<void>;
  load(url: string): Promise<void>;
  playLoop(layer: SoundLayer, urls: string[], fadeMs: number): Promise<void>;
  stopLayer(layer: SoundLayer, fadeMs: number): Promise<void>;
  playOneShot(url: string): Promise<void>;
  stopOneShots(fadeMs: number): void;
  stopAll(): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
};

const LAYER_GAIN: Record<SoundLayer | "effect", number> = {
  ambience: 0.55,
  music: 0.7,
  effect: 0.85,
};

export class WebAudioBackend implements SoundBackend {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loops = new Map<SoundLayer, { sources: AudioBufferSourceNode[]; gain: GainNode; urls: string[] }>();
  private shots: AudioBufferSourceNode[] = [];
  private volume = 0.6;
  private muted = false;
  private generation = 0;

  async unlock(): Promise<void> {
    const context = this.ensure();
    if (context.state === "suspended") await context.resume();
  }

  async load(url: string): Promise<void> {
    if (this.buffers.has(url)) return;
    const generation = this.generation;
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("That sound could not be loaded.");
    const bytes = await response.arrayBuffer();
    if (generation !== this.generation) return;
    const buffer = await this.ensure().decodeAudioData(bytes.slice(0));
    if (generation !== this.generation) return;
    this.buffers.set(url, buffer);
  }

  async playLoop(layer: SoundLayer, urls: string[], fadeMs: number): Promise<void> {
    const current = this.loops.get(layer);
    if (current && current.urls.join("|") === urls.join("|")) return;
    const generation = this.generation;
    await Promise.all(urls.map((url) => this.load(url)));
    if (generation !== this.generation) return;
    await this.stopLayer(layer, fadeMs);
    if (generation !== this.generation) return;
    const context = this.ensure();
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.master as GainNode);
    const sources = urls.map((url) => {
      const source = context.createBufferSource();
      source.buffer = this.buffers.get(url) ?? null;
      source.loop = true;
      source.connect(gain);
      source.start();
      return source;
    });
    this.loops.set(layer, { sources, gain, urls });
    this.ramp(gain, LAYER_GAIN[layer], fadeMs);
  }

  async stopLayer(layer: SoundLayer, fadeMs: number): Promise<void> {
    const current = this.loops.get(layer);
    if (!current) return;
    this.loops.delete(layer);
    this.ramp(current.gain, 0, fadeMs);
    window.setTimeout(() => {
      for (const source of current.sources) {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }
    }, fadeMs);
  }

  async playOneShot(url: string): Promise<void> {
    const generation = this.generation;
    await this.load(url);
    if (generation !== this.generation) return;
    const context = this.ensure();
    const buffer = this.buffers.get(url);
    if (!buffer) return;
    const gain = context.createGain();
    gain.gain.value = LAYER_GAIN.effect;
    gain.connect(this.master as GainNode);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start();
    this.shots.push(source);
    source.onended = () => {
      this.shots = this.shots.filter((item) => item !== source);
    };
  }

  stopOneShots(fadeMs: number): void {
    const shots = this.shots;
    this.shots = [];
    window.setTimeout(() => {
      for (const source of shots) {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }
    }, fadeMs);
  }

  stopAll(): void {
    this.generation += 1;
    for (const layer of ["ambience", "music"] as const) {
      const current = this.loops.get(layer);
      if (!current) continue;
      current.gain.gain.value = 0;
      for (const source of current.sources) {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }
    }
    this.loops.clear();
    for (const source of this.shots) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }
    this.shots = [];
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyMaster();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMaster();
  }

  private ensure(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
      this.applyMaster();
    }
    return this.context;
  }

  private applyMaster(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  private ramp(gain: GainNode, value: number, fadeMs: number): void {
    const context = this.ensure();
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(value, now + Math.max(0, fadeMs) / 1000);
  }
}
