"use client";

import { useEffect, useRef, useState } from "react";

const NEAR_VIEWPORT = "200px 0px";

export function ExerciseLoop({
  name,
  videoUrl,
  posterUrl,
  compact = false,
}: {
  name: string;
  videoUrl: string | null;
  posterUrl: string | null;
  compact?: boolean;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setNear(Boolean(entry?.isIntersecting));
      },
      { rootMargin: NEAR_VIEWPORT, threshold: 0.15 },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (near && !reduceMotion && videoUrl && !videoFailed) {
      void video.play().catch(() => {
        // Autoplay can reject before the clip is ready. Keep the poster until playback starts.
      });
      return;
    }
    video.pause();
  }, [near, reduceMotion, videoUrl, videoFailed]);

  const label = `${name} form`;
  const showVideo = Boolean(videoUrl) && !reduceMotion && !videoFailed;
  const showPoster = Boolean(posterUrl) && (!showVideo || !near);

  return (
    <div
      ref={frameRef}
      className={`exercise-loop relative overflow-hidden rounded-[12px] border border-[rgba(210,176,122,0.35)] bg-[var(--color-char-3)] ${
        compact ? "aspect-[3/4] w-16 shrink-0" : "aspect-[3/4] w-full"
      }`}
    >
      {showVideo ? (
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          poster={posterUrl ?? undefined}
          aria-label={label}
          src={near ? (videoUrl ?? undefined) : undefined}
          onError={() => setVideoFailed(true)}
        />
      ) : null}
      {showPoster && posterUrl ? (
        // Signed poster from the private exercise-media bucket.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={posterUrl}
          alt={showVideo ? "" : label}
          loading="lazy"
          decoding="async"
          className={`h-full w-full object-cover ${showVideo ? "absolute inset-0" : ""}`}
        />
      ) : null}
      {!showVideo && !posterUrl ? (
        <div className="flex h-full w-full items-center justify-center px-2 text-center text-sm text-mute" role="img" aria-label={`${name} form clip unavailable`}>
          Form clip unavailable
        </div>
      ) : null}
    </div>
  );
}
