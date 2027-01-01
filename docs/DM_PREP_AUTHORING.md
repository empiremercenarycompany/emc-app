# Prep authoring guide

Write the session in Google Docs as usual. Keep the five tabs. When the DM locks the doc, export a `.docx` and send it to the app. The dashboard reads stable text labels. Color is a second cue, not the only meaning.

Older docs without these labels still import. Missing fields stay blank.

## Header block

Put this at the top of the first tab, one label per line:

```
Status: LOCKED
Format: EMC-PREP-1
Session date: 2032-01-03
Start time: 1:00 PM
End time: 4:00 PM
Time zone: MT
Duration: 180 minutes
Rules: 2024 rules
Squads: Test Squad
Characters: Piper Vale, Rowan Mox
```

`Status: LOCKED` is required before intake will accept the file. Session date, start time, and squads are how intake finds the session. A squad may be written as its full name or its abbreviation, in any capitalization, such as `Cold Cut Crew` or `CCC`.

When one prep doc is shared by every session that day, write `Sessions: all` with the session date. Intake attaches that doc to each session that day. Each session keeps its own scene, clock, notes, and reveals. Sending the file again updates every one of those sessions.

Header labels can sit anywhere on the first tab. A session with no squad still runs: the dashboard keeps that session's scene, clock, notes, and reveals to the people marked present.

## Scenes

Keep the scene heading. Under it, add:

```
Scene ID: S1
Planned minutes: 60
Priority: MUST-HIT
Trim: Skip the latch inspection if the table is slow.
Where: Front of the copper workshop
Who: Mira Latch
NPCs: Mira Latch
Stat blocks: none
Maps: Workshop floor
Handouts: none
Image: scene-gate
Nova Board: Copper Workshop
Music: Steady gears
One-shots: Metal latch
```

Who, Encounter, From, Next, Nova Board, Music, and One-shots may share one paragraph when the lines are separated by a line break. Music and One-shots may be indented and do not need bold text.

Nova Board is one ambience cue. Music is one music cue. Keep the whole line, including `/`, `&`, or parentheses. One-shots are separated by commas. Use `None` or omit a line for silence. Copy a cue name exactly when reusing a sound. The dashboard soundboard matches those names.

`Priority` is `MUST-HIT` or `OPTIONAL`. `Trim` is the cut to make when the table is behind.

## Checks

```
Check: Insight DC 12
Skill: Insight
DC: 12
Success: Mira admits she hid the spare key.
Fail: Mira changes the subject.
```

A Landing Checkpoint heading and the lines under it stay at the end of the scene before the next scene.

## Reveals, loot, and sign-off

```
Player-safe reveal: The missing wheel is in the gear loft.
Recipients: attending
Kind: truth
```

`Kind` is `truth`, `rumor`, or `false`. `Recipients` is `attending` or one character name. Import never shows these to players. Loot and sign-off labels are read on any tab.

```
Loot: Brass key
Holder: Piper Vale
```

```
Sign-off: FLAG 2 reward
Suggestion: Offer a public thank-you at the gate.
Why: The brass token is still PROPOSED.
Rebuttal: A token is easier to track as loot.
Mitigation: Ask the table which reward they want.
```

## NPCs

On the Stat Blocks and NPCs tab, a heading `Named NPCs` can hold one heading per person:

```
Named NPCs (the watch)
Chief Mara Venn (Watch Chief)
Look: Grey coat and a brass badge.
Permanent Voice Anchor: Low and even.
Character Memory Card: Keeps the gate key on a red cord.
Core Obsession: The missing wheel.
Fatal Flaw: Trusts a sealed letter.
Line He Won't Cross: Will not open the loft.
Canon Ties: The copper workshop.
Sample Lines: The gate stays shut.
```

The parenthetical on the person heading is the role. A heading that names two people, such as `Watchman Pell Dunmore (& Partner Robin)`, opens as those people.

## Images

Name each image in text (`Image: portrait-mira`) and embed the picture near that line. Portraits, scene pictures, and maps all use the same label.

## Before export

Resolve comments and suggestions, or copy them into the document. The `.docx` export can drop them. The app does not connect to Google.

A fictional example is `src/fixtures/dm-dashboard/fictional-prep.docx`. The older unlabeled sample is `fictional-prep-legacy.docx`. Sound mapping and uploads are described in `docs/DM_SOUNDBOARD.md`.
