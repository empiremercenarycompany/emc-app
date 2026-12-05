import { CharacterForm } from "@/components/character-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page } from "@/components/ui";
import { loadViewer, setupMessage } from "@/lib/company";
import { SPECIES_FALLBACK, signupSpecies } from "@/lib/rules/species-blurbs";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function NewCharacterPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  if (viewer.character) redirect("/character");
  const supabase = await createClient();
  const species = supabase
    ? (await supabase.from("content_species").select("id, name").order("name")).data
    : [];

  return (
    <Page tour="recruitment" title="Recruitment Papers" lede="You start as a commoner, grow by training, and choose a class at the week 6 ceremony.">
      {setup ? <Notice>{setup}</Notice> : null}
      {!viewer.userId ? <SignInPrompt /> : (
        <CharacterForm species={signupSpecies((species ?? []).length > 0 ? (species ?? []) : [...SPECIES_FALLBACK])} />
      )}
    </Page>
  );
}
