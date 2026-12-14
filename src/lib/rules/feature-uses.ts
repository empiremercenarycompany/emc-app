/**
 * Limited class features. Add a class by appending a row.
 * Counts follow SRD 5.2. Wording is the Company's short form.
 */

export type FeatureRecharge = "short" | "long";

export type FeatureUseDef = {
  id: string;
  name: string;
  /** 0 means the feature is not available yet. */
  usesAt: (level: number) => number;
  recharge: FeatureRecharge;
  /** Spending this spends a use of another feature instead of its own pool. */
  spends?: string;
  text: string;
};

const SECOND_WIND_BY_LEVEL = [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];

export function secondWindUses(level: number): number {
  const index = Math.min(20, Math.max(1, Math.floor(level))) - 1;
  return SECOND_WIND_BY_LEVEL[index] ?? 0;
}

export function actionSurgeUses(level: number): number {
  if (level < 2) return 0;
  return level >= 17 ? 2 : 1;
}

export const CLASS_FEATURE_USES: Record<string, FeatureUseDef[]> = {
  fighter: [
    {
      id: "second_wind",
      name: "Second Wind",
      usesAt: secondWindUses,
      recharge: "short",
      text: "Bonus action. Regain 1d10 plus your fighter level in hit points. 2 uses at levels 1 to 3, 3 at levels 4 to 9, and 4 from level 10. Regain 1 use on a short rest and all on a long rest.",
    },
    {
      id: "action_surge",
      name: "Action Surge",
      usesAt: actionSurgeUses,
      recharge: "short",
      text: "On your turn, take one extra action. You cannot use it to take the Magic action. One use until level 17, then two. Only once on a turn. Recharges on a short or long rest.",
    },
    {
      id: "tactical_mind",
      name: "Tactical Mind",
      usesAt: (level) => (level >= 2 ? 1 : 0),
      recharge: "short",
      spends: "second_wind",
      text: "When you fail an ability check, spend a Second Wind use to add 1d10 instead of healing. If the check still fails, that use is not spent.",
    },
  ],
};

export type FeatureCounter = {
  id: string;
  name: string;
  max: number;
  remaining: number;
  recharge: FeatureRecharge;
  spends: string | null;
  text: string;
};

export function featureCounters(classId: string | null, level: number, saved: Record<string, number> | null | undefined): FeatureCounter[] {
  const rows = CLASS_FEATURE_USES[classId ?? ""] ?? [];
  return rows
    .map((row) => {
      const max = row.usesAt(level);
      if (max < 1 && !row.spends) return null;
      if (row.spends && row.usesAt(level) < 1) return null;
      const poolMax = row.spends ? (rows.find((item) => item.id === row.spends)?.usesAt(level) ?? 0) : max;
      const stored = saved?.[row.spends ?? row.id];
      const remaining = stored == null ? (row.spends ? poolMax : max) : Math.min(row.spends ? poolMax : max, Math.max(0, stored));
      return {
        id: row.id,
        name: row.name,
        max: row.spends ? poolMax : max,
        remaining: row.spends ? remaining : Math.min(max, remaining),
        recharge: row.recharge,
        spends: row.spends ?? null,
        text: row.text,
      };
    })
    .filter((row): row is FeatureCounter => Boolean(row));
}

export function rechargeUses(
  classId: string | null,
  level: number,
  saved: Record<string, number>,
  rest: FeatureRecharge,
): Record<string, number> {
  const next = { ...saved };
  for (const row of CLASS_FEATURE_USES[classId ?? ""] ?? []) {
    if (row.spends) continue;
    const max = row.usesAt(level);
    if (max < 1) continue;
    if (rest === "long" || row.recharge === "short") next[row.id] = max;
  }
  return next;
}

export function spendUse(saved: Record<string, number>, counters: FeatureCounter[], id: string): Record<string, number> | null {
  const row = counters.find((item) => item.id === id);
  if (!row || row.remaining < 1) return null;
  const key = row.spends ?? row.id;
  const pool = counters.find((item) => item.id === key);
  const current = saved[key] ?? pool?.max ?? row.max;
  if (current < 1) return null;
  return { ...saved, [key]: current - 1 };
}

export function rechargeCounters(
  counters: { id: string; max: number; recharge: FeatureRecharge; spends: string | null }[],
  saved: Record<string, number>,
  rest: FeatureRecharge,
): Record<string, number> {
  const next = { ...saved };
  for (const row of counters) {
    if (row.spends) continue;
    if (rest === "long" || row.recharge === "short") next[row.id] = row.max;
  }
  return next;
}

export function refundUse(saved: Record<string, number>, counters: FeatureCounter[], id: string): Record<string, number> {
  const row = counters.find((item) => item.id === id);
  const key = row?.spends ?? id;
  const pool = counters.find((item) => item.id === key);
  const max = pool?.max ?? row?.max ?? 0;
  const current = saved[key] ?? max;
  return { ...saved, [key]: Math.min(max, current + 1) };
}
