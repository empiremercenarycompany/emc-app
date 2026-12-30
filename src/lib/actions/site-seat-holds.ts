"use server";

import { revalidatePath } from "next/cache";
import { actionClient, dbError, requireRole } from "@/lib/action-client";
import type { ActionResult } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function releaseStaffSiteSeatHold(formData: FormData): Promise<ActionResult> {
  const gate = await requireRole("staff");
  if (gate) return gate;
  const { supabase, error } = await actionClient();
  if (!supabase || error) return { error: error ?? "Sign in first." };
  const id = String(formData.get("hold_id") ?? "");
  if (!UUID.test(id)) return { error: "Choose a hold." };
  const { error: rpcError } = await supabase.rpc("staff_release_site_seat_hold", { p_id: id });
  const message = dbError(rpcError);
  if (message) return { error: message };
  revalidatePath("/dm/signups");
  return { ok: true };
}
