# DM soundboard

The live dashboard can play scene sounds in the DM browser. Audio stays on that device. A second table does not hear or control it.

## Scene lines

Keep these lines in each scene header:

```text
Nova Board: Copper Workshop
Music: Steady gears
One-shots: Metal latch
```

`Nova Board` is ambience. `Music` is one music cue. `One-shots` is a comma-separated list. `None` or a missing line means silence. Matching ignores capitalization and extra spaces. The document-level soundboard note is not a playback cue.

## Local starter tones

The short WAV files in `src/fixtures/dm-sound/` are placeholder tones for local testing. They are not offered in production. On a local dashboard, **Sound settings** can load them and map the fictional Copper Workshop cues. Production uses uploaded files or the operator preload.

## Upload and map

1. Open **Sound settings**.
2. Choose one or more MP3, M4A, AAC, OGG, or WAV files. Each file must be 4 MB or smaller.
3. Check **I have the right to use these files**.
4. Upload, then preview a file.
5. Assign each cue. Ambience may use two files together. Choose the default combat track.
6. **Play scene sound** starts the current scene. Nothing plays on page load.

Mappings are saved for the company and survive a prep re-import.

## Operator preload

An operator can load a folder of files and a mapping file without using the dashboard. On a machine that already has the local database URL:

```bash
node scripts/preload-dm-sound.mjs src/fixtures/dm-sound/preload.example.json
```

The example file names the fictional starter sounds and cue mappings. Copy it, point `files` at the audio folder, and list each mapping. Do not commit private campaign audio or a preload file that names private cues.

The manual fallback is [Open Syrinscape Nova](https://nova.syrinscape.com). This release does not control Syrinscape.
