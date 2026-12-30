/**
 * 2024 rules / SRD 5.2 point-buy costs for character creation.
 * Creation stays on 8 through 15. Growth raises use GROWTH_SCORE_COSTS through 20.
 */
export const POINT_BUY_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

/** Owner-approved Growth cap. Creation still uses POINT_BUY_COSTS. */
export const GROWTH_SCORE_MAX = 20;

/**
 * Cumulative Growth costs. 8 through 15 match creation.
 * 16 through 20 continue the +2 step that already applies at 14 and 15.
 */
export const GROWTH_SCORE_COSTS: Record<number, number> = {
  ...POINT_BUY_COSTS,
  16: 11,
  17: 13,
  18: 15,
  19: 17,
  20: 19,
};

export function pointBuyCost(score: number): number | null {
  return Object.prototype.hasOwnProperty.call(POINT_BUY_COSTS, score)
    ? POINT_BUY_COSTS[score]
    : null;
}

export function growthScoreCost(score: number): number | null {
  return Object.prototype.hasOwnProperty.call(GROWTH_SCORE_COSTS, score)
    ? GROWTH_SCORE_COSTS[score]
    : null;
}

export function growthRaiseCost(from: number, to: number): number | null {
  const fromCost = growthScoreCost(from);
  const toCost = growthScoreCost(to);
  if (fromCost == null || toCost == null) return null;
  return toCost - fromCost;
}

export function totalPointBuyCost(scores: number[]): number {
  return scores.reduce((sum, score) => {
    const cost = pointBuyCost(score);
    if (cost == null) {
      throw new Error(`Score ${score} is not on the point-buy table`);
    }
    return sum + cost;
  }, 0);
}
