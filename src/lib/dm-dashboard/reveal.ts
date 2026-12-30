export type AttendanceRow = { characterId: string; squadId: string | null };

export function revealRecipients(input: {
  attendance: AttendanceRow[];
  tableCharacterIds: string[];
  selectedCharacterId?: string | null;
}): { ok: true; characterIds: string[] } | { ok: false; error: string } {
  if (input.attendance.length === 0) return { ok: false, error: "Nobody is marked present. Nothing was revealed." };
  const table = new Set(input.tableCharacterIds);
  const present = input.attendance.map((row) => row.characterId).filter((id) => table.has(id));
  if (present.length === 0) return { ok: false, error: "No attending character is at this table." };
  if (input.selectedCharacterId) {
    if (!present.includes(input.selectedCharacterId)) {
      return { ok: false, error: "That character is not present at this table." };
    }
    return { ok: true, characterIds: [input.selectedCharacterId] };
  }
  return { ok: true, characterIds: [...new Set(present)] };
}
