import { redirect } from "next/navigation";
import { ConfirmContinueButton } from "@/components/confirm-continue-button";
import { SignInForm } from "@/components/sign-in-form";
import { Page } from "@/components/ui";
import { confirmSignIn } from "@/lib/actions/confirm-sign-in";
import { sessionIsOpen } from "@/lib/auth-finish";
import { confirmOtpType, firstSearchParam, LINK_USED_OR_EXPIRED, safeNextPath } from "@/lib/auth-next";
import { createClient } from "@/lib/supabase/server";

export default async function ConfirmSignInPage({
  searchParams,
}: {
  searchParams: Promise<{
    token_hash?: string | string[];
    type?: string | string[];
    next?: string | string[];
    error?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const tokenHash = firstSearchParam(params.token_hash);
  const type = confirmOtpType(params.type);
  const next = safeNextPath(params.next);
  const error = firstSearchParam(params.error);
  const ready = Boolean(tokenHash && type && !error);

  if (!ready) {
    const supabase = await createClient();
    if (supabase) {
      const open = await sessionIsOpen({
        getUser: async () => {
          const { data } = await supabase.auth.getUser();
          return { user: data.user };
        },
      });
      if (open) redirect(next);
    }
  }

  return (
    <Page badge title="Continue" lede="One step finishes the sign-in. The link is not used until you press the button.">
      {ready ? (
        <form action={confirmSignIn} className="flex flex-col gap-3">
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type ?? ""} />
          <input type="hidden" name="next" value={next} />
          <ConfirmContinueButton />
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <p role="alert">{LINK_USED_OR_EXPIRED}</p>
          <SignInForm nextPath={next} />
        </div>
      )}
    </Page>
  );
}
