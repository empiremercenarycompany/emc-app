/** Canonical prep squad aliases. Keep in sync with public.dm_squad_aliases. */
export const SQUAD_ALIAS_GROUPS = [
  {
    code: "rbm",
    aliases: ["rbm", "rbms", "redbullmonstersquad", "redbullmonster", "redbull"],
  },
  {
    code: "ccc",
    aliases: ["ccc", "coldcutcrew", "coldcut"],
  },
] as const;

export function squadNameKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function squadCanonicalCode(name: string): string | null {
  const key = squadNameKey(name);
  if (!key) return null;
  const stripped = key.replace(/squad$/, "") || key;
  for (const group of SQUAD_ALIAS_GROUPS) {
    if (
      group.code === key ||
      group.code === stripped ||
      (group.aliases as readonly string[]).includes(key) ||
      (group.aliases as readonly string[]).includes(stripped)
    ) {
      return group.code;
    }
  }
  return stripped;
}

export function squadAliases(name: string): string[] {
  const code = squadCanonicalCode(name);
  const group = SQUAD_ALIAS_GROUPS.find((item) => item.code === code);
  return group ? [...group.aliases] : [name];
}
