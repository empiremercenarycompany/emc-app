/** Player-facing names for limited features. Stored ids stay the rules keys. */
export function tableFeatureName(id: string, name: string): string {
  if (id === "channel_divinity") return "Oath Surge";
  return name;
}
