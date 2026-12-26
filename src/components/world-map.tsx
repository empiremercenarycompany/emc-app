"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  CITY_MAP_ALT,
  CITY_MAP_SRC,
  FIRST_RING_MAP_ALT,
  FIRST_RING_MAP_SRC,
} from "@/content/world-bleakspire";

type MapKind = "city" | "ring";

export function WorldMap() {
  const [kind, setKind] = useState<MapKind>("city");
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const src = kind === "city" ? CITY_MAP_SRC : FIRST_RING_MAP_SRC;
  const alt = kind === "city" ? CITY_MAP_ALT : FIRST_RING_MAP_ALT;

  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setFull(false);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [full]);

  function bump(delta: number) {
    setZoom((value) => Math.min(4, Math.max(1, Math.round((value + delta) * 10) / 10)));
  }

  const chart = (
    <div className={`world-map-frame${full ? " is-full" : ""}`} ref={frameRef}>
      <div className="world-map-toolbar" role="toolbar" aria-label="Map controls">
        <button type="button" className={kind === "city" ? "is-on" : undefined} aria-pressed={kind === "city"} onClick={() => { setKind("city"); setZoom(1); }}>
          City
        </button>
        <button type="button" className={kind === "ring" ? "is-on" : undefined} aria-pressed={kind === "ring"} onClick={() => { setKind("ring"); setZoom(1); }}>
          First Ring
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => bump(-0.5)}>
          Zoom out
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => bump(0.5)}>
          Zoom in
        </button>
        <button type="button" aria-label={full ? "Close full screen map" : "Open full screen map"} onClick={() => setFull((value) => !value)}>
          {full ? "Close" : "Full screen"}
        </button>
      </div>
      <div className="world-map-stage">
        {/* Player-safe chart. Lazy so Barracks and other rooms stay light. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
        />
      </div>
    </div>
  );

  return (
    <section className="world-map span-all" aria-labelledby={labelId}>
      <h2 id={labelId}>{kind === "city" ? "City map" : "First-ring region map"}</h2>
      {chart}
    </section>
  );
}
