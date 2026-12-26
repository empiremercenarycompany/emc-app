import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GazetteHome, GazetteIssueReader } from "./reader";
import {
  GAZETTE_FRAMING,
  GAZETTE_NAME,
  getGazetteArchive,
  getGazetteIssue,
  getLatestPublishedIssue,
  getUpcomingIssue,
} from "@/lib/gazette/issues";

const ROOT = path.resolve(__dirname, "../../..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("gazette pages", () => {
  it("renders the published Issue 1 masthead, credits, and New Year copy", () => {
    const latest = getLatestPublishedIssue();
    const html = renderToStaticMarkup(
      createElement(GazetteHome, {
        latest,
        upcoming: getUpcomingIssue(),
        archive: getGazetteArchive(),
        bannerSrc: "/images/gazette-banner.jpg",
      }),
    );
    expect(html).toContain(GAZETTE_NAME);
    expect(html).toContain(GAZETTE_FRAMING);
    expect(html).toContain("Issue No. 1");
    expect(html).not.toContain("Sunday, December 27, 2026");
    expect(html).toContain("Citadel Affair Settled as Order Draws Down in Bleakspire");
    expect(html).toContain("Issue No. 1 (New Year&#x27;s Edition)");
    expect(html).toContain("Vaelen Orr");
    expect(html).toContain("Tamsin Reed");
    expect(html).toContain("Chief Liaison of Bleakspire");
    expect(html).toContain("Published");
    expect(html).toContain("Sunday archive");
    expect(html).toContain('data-testid="gazette-banner"');
    expect(html).toContain('src="/images/gazette-banner.jpg"');
    expect(html).not.toContain("[To be named]");
    expect(html).not.toContain("Upcoming");
    expect(html).not.toContain("\u2014");
  });

  it("uses the Issue 1 banner image on the issue reader", () => {
    const issue = getGazetteIssue("issue-1");
    expect(issue).not.toBeNull();
    const html = renderToStaticMarkup(
      createElement(GazetteIssueReader, {
        issue: issue!,
        bannerSrc: "/images/gazette-banner.jpg",
      }),
    );
    expect(html).toContain('src="/images/gazette-banner.jpg"');
    expect(html).toContain("Vaelen Orr");
    expect(html).toContain("Tamsin Reed");
    expect(html).toContain("A Note from the Editor");
  });

  it("wires /gazette into the app and keeps the published copy free of em dashes", () => {
    const home = read("src/app/gazette/page.tsx");
    const issue = read("src/app/gazette/[slug]/page.tsx");
    const nav = read("src/components/nav.tsx");
    const barracks = read("src/app/page.tsx");
    const files = [home, issue, nav, barracks, read("src/lib/gazette/issues.ts"), read("src/components/gazette/reader.tsx")];
    expect(home).toContain("GazetteHome");
    expect(issue).toContain("GazetteIssueReader");
    expect(nav).toContain('href: "/gazette"');
    expect(nav).toContain('label: "Gazette"');
    expect(barracks).toContain('href="/world"');
    expect(barracks).toContain("Latest from Bleakspire");
    expect(existsSync(path.join(ROOT, "public/images/gazette-banner.jpg"))).toBe(true);
    for (const text of files) {
      expect(text).not.toMatch(/\bToten\b/i);
      expect(text).not.toContain("\u2014");
      expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    }
  });
});
