import { growthRaiseCost, growthScoreCost } from "./point-buy";
import { ABILITIES, type AbilityName, type AbilityScores } from "./starting-array";
import { POOL_FOR_ABILITY, type PoolBalances, type PoolName } from "./pools";

export type AffordableIncrease = {
  ability: AbilityName;
  from: number;
  to: number;
  cost: number;
  pool: PoolName;
  from_pool: number;
  from_free: number;
};

export function affordableIncreases(scores: AbilityScores, pools: PoolBalances): AffordableIncrease[] {
  const increases: AffordableIncrease[] = [];
  for (const ability of ABILITIES) {
    const from = scores[ability];
    const to = from + 1;
    const cost = growthRaiseCost(from, to);
    if (cost == null || cost <= 0) continue;
    const pool = POOL_FOR_ABILITY[ability];
    const fromPool = Math.min(cost, Math.max(pools[pool], 0));
    const fromFree = cost - fromPool;
    if (fromFree > pools.free) continue;
    increases.push({
      ability,
      from,
      to,
      cost,
      pool: fromPool > 0 ? pool : "free",
      from_pool: fromPool,
      from_free: fromFree,
    });
  }
  return increases;
}

export function increaseBankLabel(
  increase: { pool: string; cost: number; from_pool?: number; from_free?: number },
  bank: Record<string, string>,
): string {
  const fromPool = increase.from_pool ?? (increase.pool === "free" ? 0 : increase.cost);
  const fromFree = increase.from_free ?? (increase.pool === "free" ? increase.cost : 0);
  if (fromPool > 0 && fromFree > 0) {
    return `${bank[increase.pool] ?? increase.pool} and ${bank.free ?? "attendance"}`;
  }
  if (fromFree > 0) return bank.free ?? "attendance";
  return bank[increase.pool] ?? "workouts";
}

export function buildTotal(scores: AbilityScores, pools: PoolBalances): number {
  const spent = ABILITIES.reduce((sum, ability) => sum + (growthScoreCost(scores[ability]) ?? 0), 0);
  return spent + pools.physical + pools.constitution + pools.mental + pools.social + pools.free;
}
