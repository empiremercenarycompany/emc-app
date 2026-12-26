export const EXERCISE_MEDIA_BUCKET = "exercise-media";
export const EXERCISE_MEDIA_TTL = 3600;

export type ExerciseMediaStatus = "draft" | "approved" | "retired";

export type GuildExercise = {
  id: string;
};

export type ExerciseMediaRow = {
  exercise_id: string;
  slug: string;
  video_path: string;
  poster_path: string;
  status: string;
};

export type SignedExerciseMedia = {
  slug: string;
  videoUrl: string | null;
  posterUrl: string | null;
  status: string;
};

type SignedUrlRow = {
  error: string | null;
  path: string | null;
  signedUrl: string | null;
  signedURL?: string | null;
};

export type ExerciseMediaClient = {
  storage: {
    from: (bucket: string) => {
      createSignedUrls: (
        paths: string[],
        expiresIn: number,
      ) => PromiseLike<{ data: SignedUrlRow[] | null; error: { message: string } | null }>;
    };
  };
};

function uniquePaths(rows: ExerciseMediaRow[]): string[] {
  const paths = new Set<string>();
  for (const row of rows) {
    if (row.video_path) paths.add(row.video_path);
    if (row.poster_path) paths.add(row.poster_path);
  }
  return [...paths];
}

/**
 * Batch-sign approved form clips for a guild. One storage call, keyed by exercise id.
 * Draft or retired rows, and media for exercises outside the given list, stay out.
 */
export async function signedExerciseMediaMap(
  supabase: ExerciseMediaClient,
  exercises: GuildExercise[],
  media: ExerciseMediaRow[],
): Promise<Record<string, SignedExerciseMedia>> {
  const allowed = new Set(exercises.map((exercise) => exercise.id));
  const approved = media.filter((row) => row.status === "approved" && allowed.has(row.exercise_id));
  const result: Record<string, SignedExerciseMedia> = {};
  if (approved.length === 0) return result;

  const paths = uniquePaths(approved);
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data, error } = await supabase.storage
      .from(EXERCISE_MEDIA_BUCKET)
      .createSignedUrls(paths, EXERCISE_MEDIA_TTL);
    if (!error) {
      for (const row of data ?? []) {
        const url = row.signedUrl ?? row.signedURL ?? null;
        if (row.path && url && !row.error) signed.set(row.path, url);
      }
    }
  }

  for (const row of approved) {
    result[row.exercise_id] = {
      slug: row.slug,
      videoUrl: signed.get(row.video_path) ?? null,
      posterUrl: signed.get(row.poster_path) ?? null,
      status: row.status,
    };
  }
  return result;
}
