/** Bottom bar and Train section routes. Kept out of the client nav so tests can lock them. */

export const PRIMARY_TABS = [
  { href: "/", label: "Barracks", icon: "barracks" },
  { href: "/work", label: "Train", icon: "train" },
  { href: "/missions", label: "Missions", icon: "missions" },
  { href: "/goals", label: "Goals", icon: "goals" },
  { href: "/character", label: "Character", icon: "character" },
] as const;

export type PrimaryTabIcon = (typeof PRIMARY_TABS)[number]["icon"];

/** Train tab lands on Work and stays lit for the other workout rooms. */
export const TRAIN_PATHS = ["/work", "/journal", "/check-in", "/library"] as const;

export const TRAIN_SECTIONS = [
  { href: "/work", label: "Work" },
  { href: "/journal", label: "Journal" },
  { href: "/check-in", label: "Check-in" },
  { href: "/library", label: "Library" },
] as const;

export function pathMatches(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isTrainPath(pathname: string): boolean {
  return TRAIN_PATHS.some((href) => pathMatches(pathname, href));
}

export function isPrimaryTabActive(href: string, pathname: string): boolean {
  if (href === "/work") return isTrainPath(pathname);
  return pathMatches(pathname, href);
}
