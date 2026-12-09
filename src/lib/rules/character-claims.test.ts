import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assignConfirmCopy,
  assignPreviewToUi,
  assignSubmitToUi,
  BAD_CODE,
  CLAIM_INTRO,
  CLAIM_LINK,
  CLAIM_TITLE,
  claimPreviewToUi,
  claimReplaceCopy,
  claimSubmitToUi,
  claimTakeCopy,
  codeOpenLabel,
  displayClaimCode,
  GIVE_CODE,
  NO_OPEN_CODE,
  NO_SIGNED_IN_PLAYER,
  OFFICER_SHEETS_INTRO,
  OFFICER_SHEETS_TITLE,
  parseClaimableCharacters,
  replaceAssignWarning,
} from "./character-claims";

const NOW = new Date("2026-12-09T00:00:00.000Z");

describe("claim code display", () => {
  it("normalises case, spaces, and a missing hyphen", () => {
    expect(displayClaimCode("abcde-fghjk")).toBe("ABCDE-FGHJK");
    expect(displayClaimCode("abcde fghjk")).toBe("ABCDE-FGHJK");
    expect(displayClaimCode("abcdeFGHJK")).toBe("ABCDE-FGHJK");
    expect(displayClaimCode("  ab ")).toBe("AB");
    expect(displayClaimCode("")).toBe("");
  });

  it("labels an open code in Denver time", () => {
    expect(codeOpenLabel(null, NOW)).toBe(NO_OPEN_CODE);
    expect(codeOpenLabel("2026-12-01T00:00:00.000Z", NOW)).toBe(NO_OPEN_CODE);
    const label = codeOpenLabel("2026-12-23T19:30:00.000Z", NOW);
    expect(label).toMatch(/^Code open until Dec 23, 2026, 12:30 PM (MST|GMT-7)$/);
  });
});

describe("claim preview mapping", () => {
  it("maps a bad code, a free sheet, and a replace question", () => {
    expect(claimPreviewToUi({ ok: false, message: BAD_CODE }, "ABCDE-FGHJK")).toEqual({
      kind: "bad",
      message: BAD_CODE,
    });
    expect(claimPreviewToUi({ ok: true, has_character: false, character_name: "Test Officer North" }, "abcde fghjk")).toEqual({
      kind: "take",
      characterName: "Test Officer North",
      code: "abcde fghjk",
    });
    expect(
      claimPreviewToUi(
        {
          ok: true,
          has_character: true,
          character_name: "Test Officer West",
          current_character_name: "Test Recruit Spare",
        },
        "WEST1-CODE2",
      ),
    ).toEqual({
      kind: "replace",
      characterName: "Test Officer West",
      currentCharacterName: "Test Recruit Spare",
      code: "WEST1-CODE2",
    });
  });

  it("turns a needs_overwrite claim into the replace question", () => {
    expect(
      claimSubmitToUi(
        { ok: false, needs_overwrite: true, character_name: "Test Officer West", current_character_name: "Test Recruit Spare" },
        "WEST1-CODE2",
      ),
    ).toEqual({
      kind: "replace",
      characterName: "Test Officer West",
      currentCharacterName: "Test Recruit Spare",
      code: "WEST1-CODE2",
    });
    expect(claimSubmitToUi({ ok: true, character_id: "abc" }, "WEST1-CODE2")).toEqual({ ok: true });
  });
});

describe("assign preview mapping", () => {
  it("hides the email and warns when the player already has a sheet", () => {
    expect(assignPreviewToUi({ found: false }, "char-1")).toEqual({ kind: "missing" });
    const clear = assignPreviewToUi(
      { found: true, profile_id: "profile-1", display_name: "Example Player", has_character: false, character_name: "Test Officer North" },
      "char-1",
    );
    expect(clear).toEqual({
      kind: "assign",
      displayName: "Example Player",
      profileId: "profile-1",
      characterId: "char-1",
    });
    expect(JSON.stringify(clear)).not.toContain("@");
    const replace = assignPreviewToUi(
      {
        found: true,
        profile_id: "profile-2",
        display_name: "Spare Recruit",
        has_character: true,
        current_character_name: "Test Recruit Spare",
      },
      "char-2",
    );
    expect(replace).toEqual({
      kind: "replace",
      displayName: "Spare Recruit",
      profileId: "profile-2",
      characterId: "char-2",
      currentCharacterName: "Test Recruit Spare",
    });
    expect(
      assignSubmitToUi(
        { ok: false, needs_overwrite: true, current_character_name: "Test Recruit Spare" },
        { profileId: "profile-2", characterId: "char-2", displayName: "Spare Recruit" },
      ),
    ).toEqual(replace);
  });
});

describe("claim copy", () => {
  it("uses the agreed sentences and no long dashes", () => {
    expect(OFFICER_SHEETS_TITLE).toBe("Officer sheets");
    expect(OFFICER_SHEETS_INTRO).toBe(
      "Link an officer sheet to the player who plays it. Issue a one-time code, or assign by email if they have already signed in.",
    );
    expect(CLAIM_TITLE).toBe("Claim your character");
    expect(CLAIM_INTRO).toBe("Your DM gives you a code for your character sheet. Enter it here.");
    expect(CLAIM_LINK).toBe("Have an officer code from the DM?");
    expect(GIVE_CODE).toBe("Give this code to the player. It works once and lasts 14 days. You will not see it again.");
    expect(NO_SIGNED_IN_PLAYER).toBe(
      "No signed-in player has that email. They need to sign in to the app once first.",
    );
    expect(replaceAssignWarning("Test Recruit Spare")).toBe(
      "This player already has Test Recruit Spare. Assigning will replace it. Their old character will be archived with its goals and logs, not deleted.",
    );
    expect(claimTakeCopy("Test Officer North")).toBe("This code is for Test Officer North.");
    expect(claimReplaceCopy("Test Officer West", "Test Recruit Spare")).toBe(
      "This code is for Test Officer West. You already have Test Recruit Spare. Do you want to replace it? Your current character will be archived with its goals and logs. It is not deleted, and the DM can see it.",
    );
    expect(assignConfirmCopy("Example Player")).toBe(
      "Assign this sheet to Example Player. Confirm this is the right person.",
    );
    const files = [
      "src/lib/rules/character-claims.ts",
      "src/lib/actions/character-claims.ts",
      "src/components/officer-sheets.tsx",
      "src/components/claim-form.tsx",
      "src/app/dm/characters/page.tsx",
      "src/app/claim/page.tsx",
    ];
    for (const file of files) {
      const text = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(text, file).not.toContain("\u2014");
      expect(text, file).not.toContain("\u2013");
    }
  });
});

describe("claimable list", () => {
  it("keeps the squad name and the open-code label", () => {
    const rows = parseClaimableCharacters(
      [
        {
          character_id: "c1",
          character_name: "Test Officer North",
          squad_name: "Northwatch",
          open_code_expires_at: "2026-12-23T19:30:00.000Z",
        },
        { character_id: "c2", character_name: "Test Officer West", squad_name: null, open_code_expires_at: null },
      ],
      NOW,
    );
    expect(rows[0]?.squadName).toBe("Northwatch");
    expect(rows[0]?.hasOpenCode).toBe(true);
    expect(rows[0]?.codeLabel.startsWith("Code open until ")).toBe(true);
    expect(rows[1]).toMatchObject({ codeLabel: NO_OPEN_CODE, hasOpenCode: false, squadName: null });
  });
});
