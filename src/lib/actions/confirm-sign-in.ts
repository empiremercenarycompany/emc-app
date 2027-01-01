"use server";

import { redirect } from "next/navigation";
import { completeEmailSignIn } from "@/lib/auth-finish";
import { confirmOtpType, safeNextPath } from "@/lib/auth-next";
import { createClient } from "@/lib/supabase/server";

function confirmErrorPath(next: string): string {
  return `/auth/confirm?error=link&next=${encodeURIComponent(next)}`;
}

/** Uses the link only after the player presses Continue. A GET never calls this. */
export async function confirmSignIn(formData: FormData) {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = confirmOtpType(String(formData.get("type") ?? ""));
  const next = safeNextPath(String(formData.get("next") ?? ""));
  if (!tokenHash || !type) redirect(confirmErrorPath(next));
  const supabase = await createClient();
  if (!supabase) redirect(confirmErrorPath(next));
  const signedIn = await completeEmailSignIn({
    verify: () => supabase.auth.verifyOtp({ token_hash: tokenHash, type }),
    getUser: async () => {
      const { data } = await supabase.auth.getUser();
      return { user: data.user };
    },
  });
  if (!signedIn) redirect(confirmErrorPath(next));
  redirect(next);
}
