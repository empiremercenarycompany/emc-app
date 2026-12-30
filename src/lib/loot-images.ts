export const LOOT_IMAGE_BUCKET = "loot-images";
export const LOOT_IMAGE_MAX_UPLOAD = 2 * 1024 * 1024;

const MIME = ["image/jpeg", "image/png", "image/webp"] as const;
const OBJECT_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/image\.(webp|jpe?g|png)$/i;

type StorageClient = {
  storage: {
    from: (bucket: string) => {
      createSignedUrl: (
        path: string,
        expiresIn: number,
      ) => Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }>;
    };
  };
};

const HOUR = 60 * 60;

export function lootImageRejection(file: { type: string; size: number }): string | null {
  if (!MIME.includes(file.type as (typeof MIME)[number])) return "Use a JPEG, PNG, or WebP.";
  if (file.size > LOOT_IMAGE_MAX_UPLOAD) return "That image is over 2MB.";
  if (file.size < 1) return "That image is empty.";
  return null;
}

export function lootImageExtension(type: string): "webp" | "jpg" | "png" | null {
  if (type === "image/webp") return "webp";
  if (type === "image/png") return "png";
  if (type === "image/jpeg") return "jpg";
  return null;
}

export function lootImageObjectName(lineId: string, ext: "webp" | "jpg" | "png"): string | null {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lineId)) return null;
  return `${lineId}/image.${ext}`;
}

export function isLootImageObjectPath(value: string | null | undefined): value is string {
  return Boolean(value && OBJECT_PATH.test(value));
}

export async function signedLootImageUrl(
  supabase: StorageClient,
  path: string | null | undefined,
): Promise<string | null> {
  if (!isLootImageObjectPath(path)) return null;
  const { data, error } = await supabase.storage.from(LOOT_IMAGE_BUCKET).createSignedUrl(path, HOUR);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export function lootImageSrc(imageUrl: string | null | undefined, signedPathUrl: string | null | undefined): string | null {
  if (signedPathUrl) return signedPathUrl;
  if (imageUrl && imageUrl.startsWith("https://")) return imageUrl;
  return null;
}
