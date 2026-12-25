import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveGazetteBanner } from "./banner";
import { GAZETTE_DEFAULT_BANNER, gazetteBannerCandidate, getGazetteIssue, type GazetteIssue } from "./issues";

const base: GazetteIssue = {
  slug: "issue-1",
  issueNumber: 1,
  publishedDate: "2026-12-27",
  title: "Issue 1",
  subtitle: "Upcoming",
  sections: [{ paragraphs: ["Held."] }],
  status: "upcoming",
};

describe("gazette banner", () => {
  it("falls back to the default banner path and returns null when the file is absent", () => {
    expect(gazetteBannerCandidate()).toBe(GAZETTE_DEFAULT_BANNER);
    expect(resolveGazetteBanner({ ...base, bannerImage: "/images/missing-gazette.png" })).toBeNull();
    expect(resolveGazetteBanner({ ...base, bannerImage: "/../secret.png" })).toBeNull();
  });

  it("resolves the published Issue 1 banner from public/images", () => {
    const issue = getGazetteIssue("issue-1");
    expect(issue?.bannerImage).toBe("/images/gazette-banner.jpg");
    expect(existsSync(path.join(process.cwd(), "public/images/gazette-banner.jpg"))).toBe(true);
    expect(resolveGazetteBanner(issue)).toBe("/images/gazette-banner.jpg");
    expect(resolveGazetteBanner()).toBe("/images/gazette-banner.jpg");
  });
});
