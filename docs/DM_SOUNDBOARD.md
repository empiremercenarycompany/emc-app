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

An operator can preload audio with the intake bearer secret. No database URL and no service role key are required. Each file is sent in its own request, so a library of about 27 MP3s stays under the host request limit. Each file must be 4 MB or smaller. Running the command again updates the same keys.

```bash
APP_ORIGIN="https://example.test" \
EMC_DM_PREP_INTAKE_SECRET="$EMC_DM_PREP_INTAKE_SECRET" \
node scripts/preload-dm-sound.mjs path/to/preload.json
```

The JSON names a `directory` and a `files` list. Each file needs `key`, `file`, `title`, `source`, `author`, `license`, and `attribution`. `licenseUrl` is optional. The script sets the MIME type from the file extension, including `audio/mpeg` for MP3. Do not commit private campaign audio or a preload file that names private cues.

The manual fallback is [Open Syrinscape Nova](https://nova.syrinscape.com). This release does not control Syrinscape.
