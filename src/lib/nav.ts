/** Bottom bar and Train section routes. Kept out of the client nav so tests can lock them. */

export const PRIMARY_TABS = [
  { href: "/", label: "Barracks", icon: "barracks" },
  { href: "/work", label: "Train", icon: "train" },
  { href: "/goals", label: "Goals", icon: "goals" },
  { href: "/world", label: "World", icon: "world" },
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

/** Goals tab stays lit for personal goals and the Missions board. */
export const GOALS_PATHS = ["/goals", "/missions"] as const;

export const GOALS_SECTIONS = [
  { href: "/goals", label: "My Goals" },
  { href: "/missions", label: "Missions" },
] as const;

/** World tab stays lit for Bleakspire, The Sirath, Gazette, and Notices. */
export const WORLD_PATHS = ["/world", "/sirath", "/gazette", "/documents"] as const;

export const WORLD_SECTIONS = [
  { href: "/world", label: "Bleakspire" },
  { href: "/sirath", label: "The Sirath" },
  { href: "/gazette", label: "Gazette" },
] as const;

export function pathMatches(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isTrainPath(pathname: string): boolean {
  return TRAIN_PATHS.some((href) => pathMatches(pathname, href));
}

export function isGoalsPath(pathname: string): boolean {
  return GOALS_PATHS.some((href) => pathMatches(pathname, href));
}

export function isWorldPath(pathname: string): boolean {
  return WORLD_PATHS.some((href) => pathMatches(pathname, href));
}

export function isPrimaryTabActive(href: string, pathname: string): boolean {
  if (href === "/work") return isTrainPath(pathname);
  if (href === "/goals") return isGoalsPath(pathname);
  if (href === "/world") return isWorldPath(pathname);
  return pathMatches(pathname, href);
}
