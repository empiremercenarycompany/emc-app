import Link from "next/link";
import { Choice } from "@/components/choice";
import { EmptyState } from "@/components/empty-state";
import { ExerciseFormLibrary, type FormLibraryExercise } from "@/components/exercise-form-library";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { ResultForm } from "@/components/result-form";
import { TrainNav } from "@/components/train-nav";
import { Notice, Page, Panel } from "@/components/ui";
import { saveDrill, setPublished } from "@/lib/actions/library";
import { loadViewer, setupMessage } from "@/lib/company";
import { signedExerciseMediaMap, type ExerciseMediaRow } from "@/lib/exercise-media";
import { COMPONENT_LABELS, STR_COMPONENTS } from "@/lib/rules/library";
import { createClient } from "@/lib/supabase/server";
import { isLibraryEditor } from "@/lib/types";

export default async function LibraryPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const [drills, exercises, media] =
    supabase && viewer.guildId
      ? await Promise.all([
          supabase
            .from("workout_library")
            .select("id, title, attribute, tier, published, components, workout_versions(equipment, instructions)")
            .eq("guild_id", viewer.guildId)
            .order("created_at", { ascending: false })
            .then((result) => result.data),
          supabase
            .from("exercises")
            .select("id, name, focus, cues, status")
            .eq("guild_id", viewer.guildId)
            .eq("status", "approved")
            .order("name")
            .then((result) => result.data),
          supabase
            .from("exercise_media")
            .select("exercise_id, slug, video_path, poster_path, status")
            .eq("guild_id", viewer.guildId)
            .eq("status", "approved")
            .then((result) => result.data),
        ])
      : [[], [], []];
  const editor = isLibraryEditor(viewer.role);
  const approvedExercises = exercises ?? [];
  const mediaUrls =
    supabase && approvedExercises.length
      ? await signedExerciseMediaMap(supabase, approvedExercises, (media ?? []) as ExerciseMediaRow[])
      : {};
  const formLibrary: FormLibraryExercise[] = approvedExercises.map((exercise) => {
    const clip = mediaUrls[exercise.id];
    return {
      id: exercise.id,
      name: exercise.name,
      focus: exercise.focus,
      cues: exercise.cues,
      videoUrl: clip?.videoUrl ?? null,
      posterUrl: clip?.posterUrl ?? null,
    };
  });

  return (
    <Page tour="library" title="Library" lede="Company workouts. Each one has a gym version, a lighter version, and a home version." leading={<TrainNav />}>
      {setup ? <Notice>{setup}</Notice> : null}
      {!viewer.userId ? <SignInPrompt /> : null}
      {formLibrary.length > 0 ? (
        <Panel title="Exercise Form Library" wide>
          <p className="text-mute">Approved form loops. Watch the clip, then match the cues.</p>
          <ExerciseFormLibrary exercises={formLibrary} />
        </Panel>
      ) : null}
      {(drills ?? [])
        .filter((drill) => drill.published || editor || viewer.role === "dm")
        .map((drill) => (
          <Panel key={drill.id} title={drill.title}>
            <p className="text-mute">
              {drill.attribute} · {drill.published ? "Published" : "Draft"}
            </p>
            {(drill.workout_versions ?? []).map((version: { equipment: string; instructions?: string | null }) => (
              <div key={`${drill.id}-${version.equipment}`}>
                <p className="font-bold">
                  {version.equipment === "full_gym" ? "Gym" : version.equipment === "functional" ? "Lighter" : "Home"}
                </p>
                <p>{version.instructions?.trim() || "Instructions land here when the drill is written."}</p>
              </div>
            ))}
            {editor || (viewer.role === "dm" && drill.published) ? (
              <ResultForm action={setPublished} submit={drill.published ? "Unpublish" : "Publish"} secondary>
                <input type="hidden" name="id" value={drill.id} />
                <input type="hidden" name="published" value={drill.published ? "false" : "true"} />
              </ResultForm>
            ) : null}
          </Panel>
        ))}
      {(drills ?? []).filter((drill) => drill.published || editor || viewer.role === "dm").length === 0 && formLibrary.length === 0 ? (
        <EmptyState
          title="No drills yet."
          action={
            <Link className="button" href="/work">
              Record work
            </Link>
          }
        >
          <p>Your coach posts them before a session.</p>
        </EmptyState>
      ) : null}
      {editor ? (
        <Panel title="New drill">
          <ResultForm action={saveDrill} submit="Save drill">
            <input name="title" required placeholder="Title" />
            <select name="attribute" defaultValue="str">
              {["str", "dex", "con", "int", "wis", "cha"].map((attribute) => (
                <option key={attribute} value={attribute}>
                  {attribute}
                </option>
              ))}
            </select>
            <select name="tier" defaultValue="recruit">
              <option value="recruit">Recruit</option>
              <option value="inducted">Inducted</option>
              <option value="veteran">Veteran</option>
            </select>
            <fieldset className="flex flex-col gap-1">
              <legend>Strength movements</legend>
              {STR_COMPONENTS.map((component) => (
                <Choice key={component} name="components" value={component}>
                  {COMPONENT_LABELS[component]}
                </Choice>
              ))}
            </fieldset>
            <label>
              Functional
              <textarea name="instructions_functional" />
            </label>
            <label>
              Full gym
              <textarea name="instructions_full_gym" />
            </label>
            <label>
              At home
              <textarea name="instructions_at_home" />
            </label>
            <Choice name="publish">Publish now</Choice>
          </ResultForm>
          <p className="text-sm text-mute">Veteran drills stay closed.</p>
        </Panel>
      ) : null}
    </Page>
  );
}
