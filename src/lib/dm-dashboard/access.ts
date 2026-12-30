import { actionClient } from "@/lib/action-client";
import { isDmOrAdmin, type AppRole } from "@/lib/types";

export async function requireDashboardDm() {
  const { supabase, user, error } = await actionClient();
  if (!supabase || !user || error) return { supabase: null, user: null, guildId: null, error: error ?? "Sign in first." };
  const { data: profile } = await supabase.from("profiles").select("app_role").eq("id", user.id).maybeSingle();
  const role = (profile?.app_role as AppRole | undefined) ?? "player";
  if (!isDmOrAdmin(role)) return { supabase, user, guildId: null, error: "DM or admin role required." };
  const { data: membership } = await supabase.from("guild_memberships").select("guild_id").eq("user_id", user.id).maybeSingle();
  if (!membership?.guild_id) return { supabase, user, guildId: null, error: "Join the company first." };
  return { supabase, user, guildId: membership.guild_id as string, error: null };
}
