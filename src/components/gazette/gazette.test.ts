import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GazetteHome, GazetteIssueReader } from "./reader";
import {
  GAZETTE_FIRST_ISSUE_NOTICE,
  GAZETTE_FRAMING,
  GAZETTE_NAME,
  GAZETTE_UNNAMED_CREDIT,
  getGazetteArchive,
  getLatestPublishedIssue,
  getUpcomingIssue,
} from "@/lib/gazette/issues";

const ROOT = path.resolve(__dirname, "../../..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("gazette pages", () => {
  it("renders the Greenmantle Gazette masthead, Sunday schedule, and upcoming Issue 1", () => {
    const html = renderToStaticMarkup(
      createElement(GazetteHome, {
        latest: getLatestPublishedIssue(),
        upcoming: getUpcomingIssue(),
        archive: getGazetteArchive(),
        bannerSrc: null,
      }),
    );
    expect(html).toContain(GAZETTE_NAME);
    expect(html).toContain(GAZETTE_FRAMING);
    expect(html).toContain(GAZETTE_FIRST_ISSUE_NOTICE);
    expect(html).toContain("Sunday, December 27, 2026");
    expect(html).toContain("Issue 1");
    expect(html).toContain("Upcoming");
    expect(html).toContain(`Editor`);
    expect(html).toContain(`Correspondent`);
    expect(html).toContain(GAZETTE_UNNAMED_CREDIT);
    expect(html).toContain("Sunday archive");
    expect(html).toContain('data-testid="gazette-banner"');
    expect(html).toContain("GREENMANTLE GAZETTE");
    expect(html).not.toContain("/images/gazette-banner.png");
  });

  it("uses a custom banner image when one is present", () => {
    const issue = getUpcomingIssue();
    expect(issue).not.toBeNull();
    const html = renderToStaticMarkup(
      createElement(GazetteIssueReader, {
        issue: issue!,
        bannerSrc: "/images/gazette-banner.png",
      }),
    );
    expect(html).toContain('src="/images/gazette-banner.png"');
    expect(html).toContain(GAZETTE_FIRST_ISSUE_NOTICE);
  });

  it("wires /gazette into the app and keeps invented names out of the copy", () => {
    const home = read("src/app/gazette/page.tsx");
    const issue = read("src/app/gazette/[slug]/page.tsx");
    const nav = read("src/components/nav.tsx");
    const barracks = read("src/app/page.tsx");
    const files = [home, issue, nav, barracks, read("src/lib/gazette/issues.ts"), read("src/components/gazette/reader.tsx")];
    expect(home).toContain("GazetteHome");
    expect(issue).toContain("GazetteIssueReader");
    expect(nav).toContain('href: "/gazette"');
    expect(nav).toContain('label: "Gazette"');
    expect(barracks).toContain('href="/gazette"');
    expect(barracks).toContain("GAZETTE_NAME");
    for (const text of files) {
      expect(text).not.toMatch(/Saffron/i);
      expect(text).not.toMatch(/\bToten\b/i);
      expect(text).not.toContain("\u2014");
      expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    }
  });
});
