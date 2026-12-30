/** Table HP changes. Temp HP absorbs damage first and does not stack. */

export function applyDamage(currentHp: number, tempHp: number, amount: number): { currentHp: number; tempHp: number } {
  const hit = Math.max(0, Math.floor(amount));
  const fromTemp = Math.min(Math.max(0, tempHp), hit);
  return {
    tempHp: Math.max(0, tempHp) - fromTemp,
    currentHp: Math.max(0, currentHp - (hit - fromTemp)),
  };
}

export function applyHeal(currentHp: number, maxHp: number, amount: number): number {
  const gain = Math.max(0, Math.floor(amount));
  return Math.min(Math.max(0, maxHp), Math.max(0, currentHp) + gain);
}

export function grantTempHp(currentTemp: number, amount: number): number {
  const next = Math.max(0, Math.floor(amount));
  return Math.max(Math.max(0, currentTemp), next);
}
