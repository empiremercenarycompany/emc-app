import { headers } from "next/headers";
import { DevLogin } from "@/components/dev-login";
import { ThemeToggle } from "@/components/theme-toggle";
import { Page } from "@/components/ui";
import { SignInForm } from "@/components/sign-in-form";
import { LINK_USED_OR_EXPIRED, safeNextPath } from "@/lib/auth-next";
import { devLoginAllowed } from "@/lib/dev-login";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const host = (await headers()).get("host");
  const devLogin = devLoginAllowed(process.env.NEXT_PUBLIC_DEV_LOGIN, host);
  const nextPath = safeNextPath(params.next);
  return (
    <Page
      badge
      title="Join the Company"
      lede="Enter your email and we'll send you a sign-in link. No password needed."
      leading={<ThemeToggle />}
    >
      <div className="flex flex-col gap-3">
        {params.error ? <p role="alert">{LINK_USED_OR_EXPIRED}</p> : null}
        <SignInForm nextPath={nextPath} />
        {devLogin ? <DevLogin nextPath={nextPath} /> : null}
      </div>
    </Page>
  );
}
