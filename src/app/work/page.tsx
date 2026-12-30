import Link from "next/link";
import { GrowthSlots } from "@/components/growth-slots";
import { ResultForm } from "@/components/result-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { TrainNav } from "@/components/train-nav";
import { Notice, Page, Panel } from "@/components/ui";
import { WorkKindFields } from "@/components/work-kind";
import { logWorkout } from "@/lib/actions/activity";
import { loadViewer, setupMessage } from "@/lib/company";
import { BAD_DAY_LINE, BAD_DAY_READY, BAD_DAY_WORKOUT } from "@/content/bad-day";
import { AWARD_WINDOW_DAYS, GROWTH_LAUNCH_DATE } from "@/lib/pacing-config";
import { backfillWindowLine } from "@/lib/rules/growth-line";
import { EQUIPMENT_LABELS, EQUIPMENT_VERSIONS } from "@/lib/rules/library";
import { createClient } from "@/lib/supabase/server";

export default async function WorkPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const tier = viewer.character?.inducted_at ? "inducted" : "recruit";
  const [drills, recent, slotRows] = await Promise.all([
    supabase && viewer.guildId
      ? supabase
          .from("workout_library")
          .select("id, title, attribute, tier, workout_versions(equipment)")
          .eq("guild_id", viewer.guildId)
          .eq("published", true)
          .eq("tier", tier)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("workout_logs")
          .select("id, date, exercise, type, points_awarded, status, award_track")
          .eq("character_id", viewer.character.id)
          .order("date", { ascending: false })
          .limit(12)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("attribute_point_ledger")
          .select("pool, sealed_at, points_awarded, reversed_at")
          .eq("character_id", viewer.character.id)
          .then((result) => result.data)
      : Promise.resolve([]),
  ]);

  return (
    <Page tour="work" title="Train" lede="Work is the first Train tab. Record what you did. Your coach seals Growth at Saturday's table." leading={<TrainNav />}>
      {setup ? <Notice>{setup}</Notice> : null}
      {viewer.character ? (
        <GrowthSlots
          rows={(slotRows ?? []).map((row) => ({
            pool: row.pool,
            sealedAt: row.sealed_at,
            amount: Number(row.points_awarded),
            reversedAt: row.reversed_at,
          }))}
        />
      ) : null}
      {viewer.beginner ? (
        <Notice>Write what you did in plain words. The kind of work decides which ability it can raise.</Notice>
      ) : null}
      {viewer.userId ? <p className="text-mute">{backfillWindowLine(viewer.config?.backfill_days ?? AWARD_WINDOW_DAYS)}</p> : null}
      {!viewer.userId ? <SignInPrompt /> : null}
      {viewer.userId && !viewer.character ? (
        <p>
          <Link href="/character/new">Fill Out Recruitment Papers</Link> before recording work.
        </p>
      ) : null}
      {viewer.userId ? (
      <Panel title="Bad day? Do the minimum">
        <p>{BAD_DAY_LINE}</p>
        {BAD_DAY_READY ? <p>{BAD_DAY_WORKOUT}</p> : null}
        <p className="text-mute">The minimum counts as conditioning, toward Constitution.</p>
        <ResultForm action={logWorkout} submit="Log the minimum" primary>
          <input type="hidden" name="is_custom" value="true" />
          <input type="hidden" name="bad_day" value="on" />
          <input type="hidden" name="exercise" value="Bad day minimum" />
          <input type="hidden" name="type" value="conditioning" />
          <input type="hidden" name="bank_pool" value="constitution" />
          <input type="hidden" name="date" value={viewer.today ?? ""} />
        </ResultForm>
      </Panel>
      ) : null}
      {viewer.userId ? (
      <Panel title="What do you want to log?">
        <ResultForm action={logWorkout} submit="Record work" primary>
          <input type="hidden" name="is_custom" value="true" />
          <label>
            What you did
            <input name="exercise" required placeholder="Swing, carry, run" />
          </label>
          <WorkKindFields />
          <label>
            Date
            <input type="date" name="date" required max={viewer.today ?? undefined} defaultValue={viewer.today ?? undefined} />
          </label>
        </ResultForm>
      </Panel>
      ) : null}
      {viewer.character ? (
        <>
          <details className="border border-steel p-4">
            <summary className="tap-target">Company drills</summary>
            {(drills ?? []).length === 0 ? (
              <p className="text-mute">No published drill matches you.</p>
            ) : (
              (drills ?? []).map((drill) => (
                <ResultForm key={drill.id} action={logWorkout} submit="Record this drill">
                  <input type="hidden" name="is_custom" value="false" />
                  <input type="hidden" name="library_workout_id" value={drill.id} />
                  <p>
                    {drill.title} · {drill.attribute}
                  </p>
                  <select name="equipment" required defaultValue="">
                    <option value="" disabled>
                      Equipment
                    </option>
                    {EQUIPMENT_VERSIONS.filter((version) =>
                      (drill.workout_versions ?? []).some((row: { equipment: string }) => row.equipment === version),
                    ).map((version) => (
                      <option key={version} value={version}>
                        {EQUIPMENT_LABELS[version]}
                      </option>
                    ))}
                  </select>
                  <input type="date" name="date" required max={viewer.today ?? undefined} defaultValue={viewer.today ?? undefined} />
                  <input name="sets" inputMode="numeric" placeholder="Sets" />
                  <input name="reps" inputMode="numeric" placeholder="Reps" />
                  <input name="weight" inputMode="decimal" placeholder="Weight" />
                  <WorkKindFields />
                  <textarea name="notes" placeholder="Notes" />
                </ResultForm>
              ))
            )}
          </details>
          <Panel title="Recent">
            {(recent ?? []).length === 0 ? <p className="text-mute">No logs yet.</p> : null}
            <ul>
              {(recent ?? []).map((row) => (
                <li key={row.id}>
                  {row.date} · {row.exercise ?? row.type} ·{" "}
                  {String(row.date) < GROWTH_LAUNCH_DATE
                    ? "Practice"
                    : row.status === "awarded"
                      ? "Confirmed"
                      : row.status === "pending"
                        ? "Waiting"
                        : "Saved"}
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}
    </Page>
  );
}
