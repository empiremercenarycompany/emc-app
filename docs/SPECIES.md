# Species names

Stored ids stay the rules keys. The sheet and the recruitment papers show a player-facing name from `src/lib/rules/pending-names.ts`.

Seraph is the player name for `aasimar`. Inferni is the player name for `tiefling`. One person is an Infernus. The plural on the sheet is Inferni. The singular is `INFERNI_SINGULAR` in that same file.

Player lines:

- Seraph: "A rare folk with a faintly radiant, otherworldly look. The Alchemists look down on them."
- Inferni: "A rare folk with an otherworldly look. The Alchemists look down on them."

Do not write "inborn magic" in player text. Seraph and Inferni trait text does not use Celestial, Fiendish, heartstring, resonance, or magic.

Provisional trait labels and the Inferni eye line are constants in `pending-names.ts`: Inherited Edge, Steady Blood, Full-Body Surge, and `INFERNI_EYES`. A later rename is a one-line change in that file.

A Level 0 character receives the species' full 2024 trait set. Traits the 2024 rules unlock at level 3 or 5 stay gated until the character reaches that level.

Skill ids stay `arcana` and `religion`. Player-facing labels are Alchemy and Culture, from `src/lib/rules/skill-names.ts`.

DM note, not for the sheet: Seraph and Inferni traits are inborn heritage resonance (R-189, R-179), not the R-238 enhancement tell.
