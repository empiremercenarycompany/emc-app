"use client";

import { useState } from "react";
import { ExerciseLoop } from "@/components/exercise-loop";

export function ExerciseFormPreview({
  name,
  videoUrl,
  posterUrl,
}: {
  name: string;
  videoUrl: string | null;
  posterUrl: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!videoUrl && !posterUrl) return null;

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        className="secondary"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide form" : "Show form"}
      </button>
      {open ? (
        <div className="w-36">
          <ExerciseLoop name={name} videoUrl={videoUrl} posterUrl={posterUrl} />
        </div>
      ) : posterUrl ? (
        <button
          className="exercise-loop aspect-[3/4] w-12 overflow-hidden rounded-[8px] border border-[rgba(210,176,122,0.35)] p-0"
          type="button"
          aria-label={`Show ${name} form`}
          onClick={() => setOpen(true)}
        >
          {/* Compact poster so the builder stays short until the player asks for the loop. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        </button>
      ) : null}
    </div>
  );
}
