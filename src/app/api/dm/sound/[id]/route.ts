import { requireDashboardDm } from "@/lib/dm-dashboard/access";

export const dynamic = "force-dynamic";

function bytesFrom(value: unknown): Buffer | null {
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
  return Buffer.from(value, "base64");
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const gate = await requireDashboardDm();
  if (gate.error || !gate.supabase || !gate.guildId) {
    return new Response("Not found", { status: 404 });
  }
  const { id } = await context.params;
  const { data } = await gate.supabase
    .from("dm_sound_assets")
    .select("mime, bytes, guild_id")
    .eq("id", id)
    .eq("guild_id", gate.guildId)
    .maybeSingle();
  const bytes = bytesFrom(data?.bytes);
  if (!data || !bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": data.mime || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
