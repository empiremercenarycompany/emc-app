import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { CodexProviders } from "@/components/codex-provider";
import { DisplayFace } from "@/components/display-face";
import { FeedbackDock } from "@/components/feedback-dock";
import { SiteNav } from "@/components/nav";
import { RegisterSw } from "@/components/register-sw";
import { SiteFooter } from "@/components/site-footer";
import { ThemeSync } from "@/components/theme-toggle";
import { TourHost } from "@/components/tour";
import { themeBootScript } from "@/lib/theme";
import { TEXT_SIZE_KEY } from "@/lib/text-size";
import { isWanderlustPath, wanderlustMvpEnabled } from "@/lib/wanderlust/flag";
import { loadViewer, sessionRoleLabel } from "@/lib/company";
import { loadSirathBadge } from "@/lib/sirath/load";
import { recruitName } from "@/lib/recruit-name";
import "./globals.css";
import "@/components/sirath/sirath.css";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=EB+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=Nunito+Sans:ital,wght@0,300;0,400;0,600;1,400&display=swap";

export const metadata: Metadata = {
  title: { default: "Empire Mercenary Company", template: "%s · EMC" },
  description: "A squad, a story, and a reason to keep showing up.",
  applicationName: "EMC",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "EMC",
    statusBarStyle: "black",
    startupImage: "/icons/apple-splash.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#C6B08A" },
    { media: "(prefers-color-scheme: dark)", color: "#1C1916" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-emc-path") ?? "";
  if (isWanderlustPath(path) && wanderlustMvpEnabled()) {
    return (
      <html lang="en" suppressHydrationWarning>
        <head>
          <link rel="stylesheet" href={FONTS} />
          <script
            dangerouslySetInnerHTML={{
              __html: themeBootScript(),
            }}
          />
        </head>
        <body>
          <ThemeSync />
          <a className="skip" href="#main">
            Skip to content
          </a>
          {children}
        </body>
      </html>
    );
  }
  const viewer = await loadViewer();
  const roleLabel = sessionRoleLabel(viewer.role, viewer.canApproveLore);
  const sirathNew = await loadSirathBadge(viewer.character?.id ?? null);
  return (
    <html lang="en" data-font="body" suppressHydrationWarning>
      <head>
        {/* Stylesheet links, not next/font. The Google font loader crashes on Vercel when a file URL has no extension. */}
        <link rel="stylesheet" href={FONTS} />
        <script
          dangerouslySetInnerHTML={{
            __html: themeBootScript(),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem(${JSON.stringify(TEXT_SIZE_KEY)})==="large")document.documentElement.dataset.font="large"}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <ThemeSync />
        <a className="skip" href="#main">
          Skip to content
        </a>
        <RegisterSw />
        <DisplayFace />
        <CodexProviders beginner={viewer.beginner} userId={viewer.userId}>
          <SiteNav
            signedIn={Boolean(viewer.userId)}
            role={viewer.role}
            displayName={recruitName({
              characterName: viewer.character?.name,
              displayName: viewer.displayName,
              email: viewer.email,
            })}
            roleLabel={roleLabel}
            sirathNew={sirathNew}
          />
          {children}
          <SiteFooter />
          <FeedbackDock />
          <Suspense fallback={null}>
            <TourHost userId={viewer.userId} level={viewer.character?.level ?? null} />
          </Suspense>
        </CodexProviders>
      </body>
    </html>
  );
}
