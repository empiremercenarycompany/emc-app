import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { CodexProviders } from "@/components/codex-provider";
import { DisplayFace } from "@/components/display-face";
import { FeedbackDock } from "@/components/feedback-dock";
import { SiteNav } from "@/components/nav";
import { RunTableButton } from "@/components/run-table-button";
import { RegisterSw } from "@/components/register-sw";
import { SiteFooter } from "@/components/site-footer";
import { ThemeSync } from "@/components/theme-toggle";
import { TourHost } from "@/components/tour";
import { themeBootScript } from "@/lib/theme";
import { TEXT_SIZE_KEY } from "@/lib/text-size";
import { loadViewer, sessionRoleLabel } from "@/lib/company";
import { loadSirathBadge } from "@/lib/sirath/load";
import { recruitName } from "@/lib/recruit-name";
import { CORLEONE_DUE_FILE, CORLEONE_FILE, localFileReady } from "@/lib/brand";
import "./globals.css";
import "@/components/sirath/sirath.css";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=EB+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=Nunito+Sans:ital,wght@0,300;0,400;0,600;1,400&display=swap";

export const metadata: Metadata = {
  title: { default: "Empire Mercenary Company", template: "%s · EMC" },
  description: "A squad, a story, and a reason to keep showing up.",
  applicationName: "EMC",
  openGraph: {
    title: "Empire Mercenary Company",
    description: "Fitness and D&D together at Empire Strength and Fitness in Idaho Falls. Train during the week, and every other Saturday your squad plays.",
    type: "website",
    siteName: "Empire Mercenary Company",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Empire Mercenary Company" }],
  },
  twitter: {
    card: "summary",
    title: "Empire Mercenary Company",
    description: "Fitness and D&D together at Empire Strength and Fitness in Idaho Falls.",
    images: ["/icons/icon-512.png"],
  },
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
  robots: { index: false, follow: false },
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

async function SiteNavWithBadge({
  signedIn,
  role,
  displayName,
  roleLabel,
  characterId,
}: {
  signedIn: boolean;
  role: Parameters<typeof SiteNav>[0]["role"];
  displayName: string | null;
  roleLabel: string | null;
  characterId: string | null;
}) {
  const sirathNew = await loadSirathBadge(characterId);
  return (
    <SiteNav signedIn={signedIn} role={role} displayName={displayName} roleLabel={roleLabel} sirathNew={sirathNew} />
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await loadViewer();
  const roleLabel = sessionRoleLabel(viewer.role, viewer.canApproveLore);
  const displayName = recruitName({
    characterName: viewer.character?.name,
    displayName: viewer.displayName,
    email: viewer.email,
  });
  return (
    <html
      lang="en"
      data-font="body"
      data-corleone={localFileReady(CORLEONE_FILE) || localFileReady(CORLEONE_DUE_FILE) ? "on" : "off"}
      suppressHydrationWarning
    >
      <head>
        {/* Stylesheet links, not next/font. The Google font loader crashes on Vercel when a file URL has no extension. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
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
        <DisplayFace
          ready={localFileReady(CORLEONE_FILE) || localFileReady(CORLEONE_DUE_FILE)}
        />
        <CodexProviders beginner={viewer.beginner} userId={viewer.userId}>
          <Suspense
            fallback={
              <SiteNav
                signedIn={Boolean(viewer.userId)}
                role={viewer.role}
                displayName={displayName}
                roleLabel={roleLabel}
                sirathNew={0}
              />
            }
          >
            <SiteNavWithBadge
              signedIn={Boolean(viewer.userId)}
              role={viewer.role}
              displayName={displayName}
              roleLabel={roleLabel}
              characterId={viewer.character?.id ?? null}
            />
          </Suspense>
          <RunTableButton role={viewer.role} />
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
