/** John must approve this wording before the flag is turned on. */
export const FRIDAY_NUDGE_SUBJECT = "[PLACEHOLDER] Friday check-in";

export const FRIDAY_NUDGE_BODY =
  "[PLACEHOLDER TEXT: John must approve the exact wording before anything is sent]\n\nFriday check-in. About a minute. Nobody grades you.";

export type NudgePlayer = {
  characterId: string;
  email: string;
  weekStart: string;
};

export type NudgeTransport = {
  send(input: { to: string; subject: string; text: string }): Promise<void>;
};

export type NudgeLog = {
  alreadySent(characterId: string, weekStart: string): Promise<boolean>;
  record(characterId: string, weekStart: string): Promise<void>;
};

export function fridayNudgeEnabled(flag: string | undefined): boolean {
  return flag === "true";
}

/** Sends nothing unless the flag is on. Never includes answers or a score. */
export async function sendFridayNudges(input: {
  enabled: boolean;
  players: NudgePlayer[];
  transport: NudgeTransport;
  log: NudgeLog;
}): Promise<{ sent: number }> {
  if (!input.enabled) return { sent: 0 };
  let sent = 0;
  for (const player of input.players) {
    if (!player.email || (await input.log.alreadySent(player.characterId, player.weekStart))) continue;
    await input.transport.send({
      to: player.email,
      subject: FRIDAY_NUDGE_SUBJECT,
      text: FRIDAY_NUDGE_BODY,
    });
    await input.log.record(player.characterId, player.weekStart);
    sent += 1;
  }
  return { sent };
}
