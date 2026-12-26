import { describe, expect, it } from "vitest";
import {
  EXERCISE_MEDIA_BUCKET,
  EXERCISE_MEDIA_TTL,
  signedExerciseMediaMap,
  type ExerciseMediaClient,
  type ExerciseMediaRow,
} from "./exercise-media";

function client(handler: ExerciseMediaClient["storage"]["from"]): ExerciseMediaClient {
  return { storage: { from: handler } };
}

const squat: ExerciseMediaRow = {
  exercise_id: "ex-squat",
  slug: "sandbag-zercher-squat",
  video_path: "sandbag-zercher-squat.mp4",
  poster_path: "sandbag-zercher-squat.jpg",
  status: "approved",
};

const carry: ExerciseMediaRow = {
  exercise_id: "ex-carry",
  slug: "farmers-carry",
  video_path: "farmers-carry.mp4",
  poster_path: "farmers-carry.jpg",
  status: "approved",
};

describe("signed exercise media", () => {
  it("maps approved clips from one createSignedUrls call", async () => {
    const calls: { bucket: string; paths: string[]; expiresIn: number }[] = [];
    const supabase = client((bucket) => ({
      createSignedUrls: async (paths, expiresIn) => {
        calls.push({ bucket, paths, expiresIn });
        return {
          data: paths.map((path) => ({
            error: null,
            path,
            signedUrl: `https://signed.test/${path}`,
          })),
          error: null,
        };
      },
    }));

    const mapped = await signedExerciseMediaMap(
      supabase,
      [{ id: "ex-squat" }, { id: "ex-carry" }],
      [
        squat,
        carry,
        {
          exercise_id: "ex-draft",
          slug: "draft-move",
          video_path: "draft-move.mp4",
          poster_path: "draft-move.jpg",
          status: "draft",
        },
      ],
    );

    expect(calls).toHaveLength(1);
    expect(calls[0]?.bucket).toBe(EXERCISE_MEDIA_BUCKET);
    expect(calls[0]?.expiresIn).toBe(EXERCISE_MEDIA_TTL);
    expect(calls[0]?.paths.sort()).toEqual(
      [
        "farmers-carry.jpg",
        "farmers-carry.mp4",
        "sandbag-zercher-squat.jpg",
        "sandbag-zercher-squat.mp4",
      ].sort(),
    );
    expect(mapped).toEqual({
      "ex-squat": {
        slug: "sandbag-zercher-squat",
        videoUrl: "https://signed.test/sandbag-zercher-squat.mp4",
        posterUrl: "https://signed.test/sandbag-zercher-squat.jpg",
        status: "approved",
      },
      "ex-carry": {
        slug: "farmers-carry",
        videoUrl: "https://signed.test/farmers-carry.mp4",
        posterUrl: "https://signed.test/farmers-carry.jpg",
        status: "approved",
      },
    });
  });

  it("skips the storage call when nothing is approved", async () => {
    let called = 0;
    const supabase = client(() => ({
      createSignedUrls: async () => {
        called += 1;
        return { data: [], error: null };
      },
    }));

    const mapped = await signedExerciseMediaMap(supabase, [{ id: "ex-squat" }], [{ ...squat, status: "retired" }]);
    expect(called).toBe(0);
    expect(mapped).toEqual({});
  });

  it("leaves a URL blank when that path fails to sign", async () => {
    const supabase = client(() => ({
      createSignedUrls: async (paths) => ({
        data: paths.map((path) =>
          path.endsWith(".mp4")
            ? { error: "not found", path, signedUrl: null }
            : { error: null, path, signedUrl: `https://signed.test/${path}` },
        ),
        error: null,
      }),
    }));

    const mapped = await signedExerciseMediaMap(supabase, [{ id: "ex-squat" }], [squat]);
    expect(mapped["ex-squat"]).toEqual({
      slug: "sandbag-zercher-squat",
      videoUrl: null,
      posterUrl: "https://signed.test/sandbag-zercher-squat.jpg",
      status: "approved",
    });
  });
});
