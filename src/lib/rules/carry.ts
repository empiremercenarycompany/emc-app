/** Carrying capacity. Small and Medium use Strength times 15. Large doubles that. */

export type CarrySize = "Small" | "Medium" | "Large";

export function carrySize(species: string | null, powerfulBuild: boolean): CarrySize {
  const id = (species ?? "").toLowerCase();
  const base: CarrySize = id === "gnome" || id === "halfling" ? "Small" : "Medium";
  if (!powerfulBuild) return base;
  if (base === "Small") return "Medium";
  return "Large";
}

export function carryingCapacity(strength: number, size: CarrySize): { carry: number; drag: number; detail: string } {
  const score = Math.max(0, Math.floor(strength));
  const multiplier = size === "Large" ? 30 : 15;
  const carry = score * multiplier;
  const drag = carry * 2;
  const sizeLine = size === "Large" ? "Counted as Large" : "Small or Medium";
  return {
    carry,
    drag,
    detail: `${sizeLine}. Carry ${carry} lb (Strength ${score} x ${multiplier}). Drag, lift, or push ${drag} lb.`,
  };
}
