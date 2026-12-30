export const SOUND_MAX_BYTES = 4 * 1024 * 1024;
export const SOUND_MIME = ["audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/x-wav", "audio/wave"];

export const STARTER_SOUNDS = [
  {
    key: "workshop-ambience",
    file: "workshop-ambience.wav",
    title: "Workshop ambience",
    author: "EMC fixture",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    cueType: "ambience" as const,
    cueLabel: "Copper Workshop",
  },
  {
    key: "steady-gears",
    file: "steady-gears.wav",
    title: "Steady gears",
    author: "EMC fixture",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    cueType: "music" as const,
    cueLabel: "Steady gears",
  },
  {
    key: "metal-latch",
    file: "metal-latch.wav",
    title: "Metal latch",
    author: "EMC fixture",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    cueType: "one-shot" as const,
    cueLabel: "Metal latch",
  },
  {
    key: "combat-drums",
    file: "combat-drums.wav",
    title: "Combat drums",
    author: "EMC fixture",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    cueType: null,
    cueLabel: null,
  },
];

export function soundRejection(file: { type: string; size: number; name: string }): string | null {
  const name = file.name.toLowerCase();
  const typeOk = SOUND_MIME.includes(file.type) || /\.(mp3|m4a|aac|ogg|wav)$/.test(name);
  if (!typeOk) return "Use an MP3, M4A, AAC, OGG, or WAV file.";
  if (file.size > SOUND_MAX_BYTES) return "That sound is over 4 MB.";
  if (file.size < 1) return "That sound file is empty.";
  return null;
}
