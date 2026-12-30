/** Coin balances. gp-equivalent uses copper 100, silver 10, electrum 2, and platinum 10. */

export type CoinPurse = {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
};

export const EMPTY_PURSE: CoinPurse = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

export function gpEquivalent(purse: CoinPurse): number {
  const value = purse.cp / 100 + purse.sp / 10 + purse.ep / 2 + purse.gp + purse.pp * 10;
  return Math.round(value * 100) / 100;
}

/** Table total: one decimal, and no trailing zero. */
export function gpTotalLabel(purse: CoinPurse): string {
  const rounded = Math.round(gpEquivalent(purse) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function addPurse(left: CoinPurse, right: CoinPurse): CoinPurse {
  return {
    cp: left.cp + right.cp,
    sp: left.sp + right.sp,
    ep: left.ep + right.ep,
    gp: left.gp + right.gp,
    pp: left.pp + right.pp,
  };
}

export function purseFromPlay(play: { cp: number; sp: number; ep?: number; gp: number; pp?: number }): CoinPurse {
  return {
    cp: play.cp,
    sp: play.sp,
    ep: play.ep ?? 0,
    gp: play.gp,
    pp: play.pp ?? 0,
  };
}
