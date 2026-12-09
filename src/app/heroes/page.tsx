import Link from "next/link";
import { Page } from "@/components/ui";
import { loadViewer } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";

export default async function HeroesPage() {
  const viewer = await loadViewer();
  const supabase = await createClient();
  const earned =
    supabase && viewer.character
      ? (
          await supabase
            .from("character_achievements")
            .select("id, earned_at, achievements(name, description, hidden)")
            .eq("character_id", viewer.character.id)
            .order("earned_at", { ascending: true })
        ).data
      : [];
  const cards = (earned ?? []).flatMap((row) => {
    const achievement = Array.isArray(row.achievements) ? row.achievements[0] : row.achievements;
    if (!achievement?.name) return [];
    return [{ id: row.id, name: achievement.name, description: achievement.description ?? "" }];
  });
  return (
    <Page title="Hall of Heroes" lede="Cards you have earned.">
      {cards.length === 0 ? <p>Your first card arrives with your first workout.</p> : null}
      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li key={card.id} className="paper">
            <h2>{card.name}</h2>
            <p>{card.description}</p>
          </li>
        ))}
      </ul>
      <p>More to discover.</p>
      <p>
        <Link href="/character">Back to your character</Link>
      </p>
    </Page>
  );
}
