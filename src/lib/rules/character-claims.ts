/** Pure claim-code helpers. No database and no logging. */

export const OFFICER_SHEETS_TITLE = "Officer sheets";
export const OFFICER_SHEETS_INTRO =
  "Link an officer sheet to the player who plays it. Issue a one-time code, or assign by email if they have already signed in.";
export const CLAIM_TITLE = "Claim your character";
export const CLAIM_INTRO = "Your DM gives you a code for your character sheet. Enter it here.";
export const CLAIM_LINK = "Have an officer code from the DM?";
export const GIVE_CODE =
  "Give this code to the player. It works once and lasts 14 days. You will not see it again.";
export const BAD_CODE = "That code did not work. Check it, or ask the DM for a new one.";
export const NO_SIGNED_IN_PLAYER =
  "No signed-in player has that email. They need to sign in to the app once first.";
export const NO_OPEN_CODE = "No open code";

export type ClaimUi =
  | { kind: "bad"; message: string }
  | { kind: "take"; characterName: string; code: string }
  | { kind: "replace"; characterName: string; currentCharacterName: string; code: string };

export type AssignLook =
  | { kind: "missing" }
  | { kind: "assign"; displayName: string; profileId: string; characterId: string }
  | {
      kind: "replace";
      displayName: string;
      profileId: string;
      characterId: string;
      currentCharacterName: string;
    };

export type ClaimableRow = {
  characterId: string;
  characterName: string;
  squadName: string | null;
  openCodeExpiresAt: string | null;
  codeLabel: string;
  hasOpenCode: boolean;
};

export function displayClaimCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length <= 5) return compact;
  return `${compact.slice(0, 5)}-${compact.slice(5, 10)}`;
}

export function codeOpenLabel(expiresAt: string | null, now: Date = new Date()): string {
  if (!expiresAt) return NO_OPEN_CODE;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime()) || date.getTime() <= now.getTime()) return NO_OPEN_CODE;
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
  return `Code open until ${formatted}`;
}

export function hasOpenCode(expiresAt: string | null, now: Date = new Date()): boolean {
  return codeOpenLabel(expiresAt, now) !== NO_OPEN_CODE;
}

export function replaceAssignWarning(currentCharacterName: string): string {
  return `This player already has ${currentCharacterName}. Assigning will replace it. Their old character will be archived with its goals and logs, not deleted.`;
}

export function assignConfirmCopy(displayName: string): string {
  return `Assign this sheet to ${displayName}. Confirm this is the right person.`;
}

export function claimTakeCopy(characterName: string): string {
  return `This code is for ${characterName}.`;
}

export function claimReplaceCopy(characterName: string, currentCharacterName: string): string {
  return `This code is for ${characterName}. You already have ${currentCharacterName}. Do you want to replace it? Your current character will be archived with its goals and logs. It is not deleted, and the DM can see it.`;
}

export function claimPreviewToUi(data: unknown, code: string): ClaimUi {
  const row = asRecord(data);
  if (!row || !flag(row.ok)) {
    return { kind: "bad", message: text(row?.message) || BAD_CODE };
  }
  if (flag(row.needs_overwrite) || flag(row.has_character)) {
    return {
      kind: "replace",
      characterName: text(row.character_name),
      currentCharacterName: text(row.current_character_name) || "your current character",
      code,
    };
  }
  return { kind: "take", characterName: text(row.character_name), code };
}

export function claimSubmitToUi(data: unknown, code: string): { ok: true } | ClaimUi {
  const row = asRecord(data);
  if (row && flag(row.ok)) return { ok: true };
  if (row && flag(row.needs_overwrite)) {
    return {
      kind: "replace",
      characterName: text(row.character_name),
      currentCharacterName: text(row.current_character_name) || "your current character",
      code,
    };
  }
  return { kind: "bad", message: text(row?.message) || BAD_CODE };
}

export function assignPreviewToUi(data: unknown, characterId: string): AssignLook {
  const row = asRecord(data);
  if (!row || !flag(row.found)) return { kind: "missing" };
  const profileId = text(row.profile_id);
  const displayName = text(row.display_name) || "This player";
  if (!profileId) return { kind: "missing" };
  if (flag(row.has_character)) {
    return {
      kind: "replace",
      displayName,
      profileId,
      characterId,
      currentCharacterName: text(row.current_character_name) || "a character",
    };
  }
  return { kind: "assign", displayName, profileId, characterId };
}

export function assignSubmitToUi(
  data: unknown,
  input: { profileId: string; characterId: string; displayName: string },
): { ok: true } | { error: string } | AssignLook {
  const row = asRecord(data);
  if (row && flag(row.ok)) return { ok: true };
  if (row && flag(row.needs_overwrite)) {
    return {
      kind: "replace",
      displayName: input.displayName || "This player",
      profileId: input.profileId,
      characterId: input.characterId,
      currentCharacterName: text(row.current_character_name) || "a character",
    };
  }
  return { error: text(row?.message) || "That player could not be assigned. Try again." };
}

export function parseClaimableCharacters(data: unknown, now: Date = new Date()): ClaimableRow[] {
  if (!Array.isArray(data)) return [];
  const rows: ClaimableRow[] = [];
  for (const item of data) {
    const row = asRecord(item);
    if (!row) continue;
    const characterId = text(row.character_id);
    const characterName = text(row.character_name);
    if (!characterId || !characterName) continue;
    const openCodeExpiresAt = text(row.open_code_expires_at) || null;
    rows.push({
      characterId,
      characterName,
      squadName: text(row.squad_name) || null,
      openCodeExpiresAt,
      codeLabel: codeOpenLabel(openCodeExpiresAt, now),
      hasOpenCode: hasOpenCode(openCodeExpiresAt, now),
    });
  }
  return rows;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function flag(value: unknown): boolean {
  return value === true || value === "true";
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
