import { NextResponse } from "next/server";
import { completeEmailSignIn, sessionIsOpen } from "@/lib/auth-finish";
import { confirmOtpType, firstSearchParam, safeNextPath } from "@/lib/auth-next";
import { createClient } from "@/lib/supabase/server";

function confirmContinueUrl(url: URL, tokenHash: string, type: string, next: string) {
  const confirm = new URL("/auth/confirm", url.origin);
  confirm.searchParams.set("token_hash", tokenHash);
  confirm.searchParams.set("type", type);
  confirm.searchParams.set("next", next);
  return confirm;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"));
  const tokenHash = firstSearchParam(url.searchParams.get("token_hash"));
  const type = confirmOtpType(url.searchParams.get("type"));
  // A GET must not spend the token. Mail scanners open links; Continue verifies later.
  if (tokenHash && type) {
    return NextResponse.redirect(confirmContinueUrl(url, tokenHash, type, next));
  }

  const supabase = await createClient();
  const code = url.searchParams.get("code");
  if (code && supabase) {
    const signedIn = await completeEmailSignIn({
      verify: () => supabase.auth.exchangeCodeForSession(code),
      getUser: async () => {
        const { data } = await supabase.auth.getUser();
        return { user: data.user };
      },
    });
    if (signedIn) return NextResponse.redirect(new URL(next, url.origin));
  } else if (supabase) {
    const open = await sessionIsOpen({
      getUser: async () => {
        const { data } = await supabase.auth.getUser();
        return { user: data.user };
      },
    });
    if (open) return NextResponse.redirect(new URL(next, url.origin));
  }
  const failed = new URL("/sign-in", url.origin);
  failed.searchParams.set("error", "link");
  failed.searchParams.set("next", next);
  return NextResponse.redirect(failed);
}
