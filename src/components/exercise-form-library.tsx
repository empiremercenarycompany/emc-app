"use client";

import { useMemo, useState } from "react";
import { ExerciseLoop } from "@/components/exercise-loop";

const FOCUSES = ["strength", "dexterity", "functional"] as const;
type Focus = (typeof FOCUSES)[number];

export type FormLibraryExercise = {
  id: string;
  name: string;
  focus: string;
  cues: string | null;
  videoUrl: string | null;
  posterUrl: string | null;
};

const FOCUS_LABEL: Record<Focus, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  functional: "Functional",
};

export function ExerciseFormLibrary({ exercises }: { exercises: FormLibraryExercise[] }) {
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<Focus | "all">("all");
  const needle = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      exercises.filter((exercise) => {
        if (focus !== "all" && exercise.focus !== focus) return false;
        if (!needle) return true;
        const blob = `${exercise.name} ${exercise.focus} ${exercise.cues ?? ""}`.toLowerCase();
        return blob.includes(needle);
      }),
    [exercises, focus, needle],
  );

  return (
    <div className="flex flex-col gap-3">
      <label>
        Search
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or cue"
        />
      </label>
      <div className="chip-row filters" role="toolbar" aria-label="Exercise focus">
        <button type="button" className="filter-chip" aria-pressed={focus === "all"} onClick={() => setFocus("all")}>
          All
        </button>
        {FOCUSES.map((item) => (
          <button
            key={item}
            type="button"
            className="filter-chip"
            aria-pressed={focus === item}
            onClick={() => setFocus(item)}
          >
            {FOCUS_LABEL[item]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? <p className="text-mute">No exercises match that search.</p> : null}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((exercise) => (
          <li key={exercise.id} className="card flex flex-col gap-2">
            <ExerciseLoop name={exercise.name} videoUrl={exercise.videoUrl} posterUrl={exercise.posterUrl} />
            <h3 className="text-xl">{exercise.name}</h3>
            <p>
              <span className="filter-chip pointer-events-none inline-flex items-center px-3" aria-label={`Focus ${exercise.focus}`}>
                {FOCUS_LABEL[exercise.focus as Focus] ?? exercise.focus}
              </span>
            </p>
            {exercise.cues ? <p className="text-sm text-mute">{exercise.cues}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
