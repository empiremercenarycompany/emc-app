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
  /** Uses restored on a short rest. Defaults to all when recharge is short, otherwise 0. */
  shortGain?: number | "all";
  /** Spending this spends a use of another feature instead of its own pool. */
  spends?: string;
  text: string;
};

export type FeatureUseContext = {
  classId: string | null;
  subclassId?: string | null;
  level: number;
  proficiency: number;
  dexMod: number;
  species?: string | null;
  speciesOption?: string | null;
  feats?: string[] | null;
  traits?: string[] | null;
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

export function rageUses(level: number): number {
  if (level < 1) return 0;
  if (level >= 17) return 6;
  if (level >= 12) return 5;
  if (level >= 6) return 4;
  if (level >= 3) return 3;
  return 2;
}

export function focusPoints(level: number): number {
  if (level < 2) return 0;
  return Math.min(20, Math.max(0, Math.floor(level)));
}

export function wailsUses(dexMod: number): number {
  return Math.max(1, Math.floor(dexMod));
}

function hasFeat(feats: string[] | null | undefined, names: string[]): boolean {
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  return (feats ?? []).some((feat) => wanted.has(feat.trim().toLowerCase()));
}

function traitBlob(traits: string[] | null | undefined): string {
  return (traits ?? []).join(" ").toLowerCase();
}

export function hasBloodTempered(traits: string[] | null | undefined): boolean {
  return /blood[-\s]?tempered/.test(traitBlob(traits));
}

export function hasAchillesHeel(traits: string[] | null | undefined): boolean {
  return /achilles['’]?\s*heel/.test(traitBlob(traits));
}

export function isOrc(species: string | null | undefined): boolean {
  return (species ?? "").trim().toLowerCase() === "orc";
}

export function isStormGiant(species: string | null | undefined, option: string | null | undefined, traits?: string[] | null): boolean {
  const id = (species ?? "").trim().toLowerCase();
  const opt = (option ?? "").trim().toLowerCase();
  if (id === "goliath" && opt.includes("storm")) return true;
  return /storm['’]?s thunder/.test(traitBlob(traits));
}

export function hasLuckyFeat(feats: string[] | null | undefined): boolean {
  return hasFeat(feats, ["Lucky", "Lucky Streak"]);
}

export const CLASS_FEATURE_USES: Record<string, FeatureUseDef[]> = {
  fighter: [
    {
      id: "second_wind",
      name: "Second Wind",
      usesAt: secondWindUses,
      recharge: "short",
      shortGain: 1,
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
  monk: [
    {
      id: "focus_points",
      name: "Focus Points",
      usesAt: focusPoints,
      recharge: "short",
      text: "You have Focus Points equal to your monk level. Regain them all on a short or long rest. Spend them on Flurry of Blows, focused Patient Defense, focused Step of the Wind, or a Deflect Attacks redirect.",
    },
    {
      id: "uncanny_metabolism",
      name: "Uncanny Metabolism",
      usesAt: (level) => (level >= 2 ? 1 : 0),
      recharge: "long",
      text: "When you roll Initiative, regain all expended Focus Points and regain hit points equal to one Martial Arts die plus your monk level. Once per long rest.",
    },
  ],
  barbarian: [
    {
      id: "rage",
      name: "Rage",
      usesAt: rageUses,
      recharge: "long",
      shortGain: 1,
      text: "Bonus action. 2 uses at levels 1 and 2, then 3 at levels 3 to 5. Regain one use on a short rest and all on a long rest.",
    },
  ],
  paladin: [
    {
      id: "lay_on_hands",
      name: "Lay on Hands",
      usesAt: (level) => (level >= 1 ? Math.max(0, Math.floor(level)) * 5 : 0),
      recharge: "long",
      text: "Bonus action. Touch a creature and restore any number of hit points from a pool of 5 times your paladin level, or spend 5 from the pool to end the poisoned condition. The pool refills on a long rest.",
    },
    {
      id: "channel_divinity",
      name: "Channel Divinity",
      usesAt: (level) => (level < 3 ? 0 : level >= 11 ? 3 : 2),
      recharge: "long",
      shortGain: 1,
      text: "You have 2 uses from paladin level 3, and 3 from level 11. Regain 1 use on a short rest and all on a long rest. Divine Sense spends a use.",
    },
  ],
  druid: [
    {
      id: "wild_shape",
      name: "Wild Shape",
      usesAt: (level) => {
        if (level < 2) return 0;
        if (level >= 17) return 4;
        if (level >= 6) return 3;
        return 2;
      },
      recharge: "long",
      shortGain: 1,
      text: "Bonus action. Become a beast you have seen. 2 uses from level 2, 3 from level 6, and 4 from level 17. Regain 1 use on a short rest and all on a long rest. Wild Companion spends a use.",
    },
  ],
  ranger: [
    {
      id: "hunters_mark",
      name: "Hunter's Mark",
      usesAt: (level) => {
        if (level < 1) return 0;
        if (level >= 17) return 6;
        if (level >= 13) return 5;
        if (level >= 9) return 4;
        if (level >= 5) return 3;
        return 2;
      },
      recharge: "long",
      text: "Favored Enemy. Cast Hunter's Mark without a spell slot. 2 free casts at levels 1 to 4, then one more at levels 5, 9, 13, and 17. Regain all free casts on a long rest.",
    },
  ],
};

export type FeatureCounter = {
  id: string;
  name: string;
  max: number;
  remaining: number;
  recharge: FeatureRecharge;
  shortGain: number;
  spends: string | null;
  text: string;
};

function extraUses(ctx: FeatureUseContext): FeatureUseDef[] {
  const extras: FeatureUseDef[] = [];
  if (isOrc(ctx.species) && ctx.level >= 1) {
    extras.push({
      id: "adrenaline_rush",
      name: "Adrenaline Rush",
      usesAt: () => Math.max(1, ctx.proficiency),
      recharge: "short",
      text: "Bonus action. Dash, and gain temporary hit points equal to your proficiency bonus. Uses equal your proficiency bonus. Regain them on a short or long rest.",
    });
  }
  if (ctx.classId === "rogue" && ctx.subclassId === "phantom" && ctx.level >= 3) {
    extras.push({
      id: "wails_from_the_grave",
      name: "Wails from the Grave",
      usesAt: () => wailsUses(ctx.dexMod),
      recharge: "long",
      text: "After Sneak Attack damage, a second creature within 30 feet takes necrotic damage equal to half your Sneak Attack dice, rounded up. Uses equal your Dexterity modifier (minimum 1). Regain them on a long rest.",
    });
  }
  if (hasLuckyFeat(ctx.feats) && ctx.level >= 1) {
    extras.push({
      id: "luck_points",
      name: "Luck Points",
      usesAt: () => Math.max(1, ctx.proficiency),
      recharge: "long",
      text: "Spend one to give yourself advantage, to impose disadvantage on an attack against you, or to reroll a die. Regain them on a long rest.",
    });
  }
  if (isStormGiant(ctx.species, ctx.speciesOption, ctx.traits) && ctx.level >= 1) {
    extras.push({
      id: "storms_thunder",
      name: "Storm's Thunder",
      usesAt: () => Math.max(1, ctx.proficiency),
      recharge: "long",
      text: "When a creature you can see within 60 feet hits you, you can take a reaction to deal thunder damage equal to 1d8. Uses equal your proficiency bonus. Regain them on a long rest.",
    });
  }
  if (hasBloodTempered(ctx.traits) && ctx.level >= 1) {
    extras.push({
      id: "blood_tempered",
      name: "Blood-Tempered",
      usesAt: () => 1,
      recharge: "short",
      text: "Reaction, once per short rest. When an attack hits you, halve the damage. On a critical hit of 19 or 20, you also gain temporary hit points equal to your proficiency bonus plus your Constitution modifier.",
    });
  }
  return extras;
}

function shortGainOf(row: FeatureUseDef, max: number): number {
  if (row.shortGain === "all") return max;
  if (typeof row.shortGain === "number") return Math.max(0, row.shortGain);
  return row.recharge === "short" ? max : 0;
}

function defsFor(ctx: FeatureUseContext): FeatureUseDef[] {
  return [...(CLASS_FEATURE_USES[ctx.classId ?? ""] ?? []), ...extraUses(ctx)];
}

export function featureCounters(
  classId: string | null,
  level: number,
  saved: Record<string, number> | null | undefined,
  extra?: Omit<FeatureUseContext, "classId" | "level">,
): FeatureCounter[] {
  const ctx: FeatureUseContext = {
    classId,
    level,
    proficiency: extra?.proficiency ?? 2,
    dexMod: extra?.dexMod ?? 0,
    subclassId: extra?.subclassId,
    species: extra?.species,
    speciesOption: extra?.speciesOption,
    feats: extra?.feats,
    traits: extra?.traits,
  };
  const rows = defsFor(ctx);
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
        shortGain: shortGainOf(row, row.spends ? poolMax : max),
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
  extra?: Omit<FeatureUseContext, "classId" | "level">,
): Record<string, number> {
  const counters = featureCounters(classId, level, saved, extra);
  return rechargeCounters(counters, saved, rest);
}

export function spendUse(saved: Record<string, number>, counters: FeatureCounter[], id: string): Record<string, number> | null {
  return spendAmount(saved, counters, id, 1);
}

export function spendAmount(
  saved: Record<string, number>,
  counters: FeatureCounter[],
  id: string,
  amount: number,
): Record<string, number> | null {
  const row = counters.find((item) => item.id === id);
  const spend = Math.max(1, Math.floor(amount));
  if (!row || row.remaining < spend) return null;
  const key = row.spends ?? row.id;
  const pool = counters.find((item) => item.id === key);
  const current = saved[key] ?? pool?.max ?? row.max;
  if (current < spend) return null;
  return { ...saved, [key]: current - spend };
}

export function rechargeCounters(
  counters: { id: string; max: number; recharge: FeatureRecharge; spends: string | null; shortGain?: number }[],
  saved: Record<string, number>,
  rest: FeatureRecharge,
): Record<string, number> {
  const next = { ...saved };
  for (const row of counters) {
    if (row.spends) continue;
    if (rest === "long") {
      next[row.id] = row.max;
      continue;
    }
    const gain = row.shortGain ?? (row.recharge === "short" ? row.max : 0);
    if (gain < 1) continue;
    const current = saved[row.id] ?? row.max;
    next[row.id] = Math.min(row.max, current + gain);
  }
  if (rest === "short" || rest === "long") next.raging = 0;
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

export function restorePool(saved: Record<string, number>, counters: FeatureCounter[], id: string): Record<string, number> {
  const row = counters.find((item) => item.id === id);
  if (!row) return saved;
  return { ...saved, [id]: row.max };
}
