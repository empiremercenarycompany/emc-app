import { describe, expect, it } from "vitest";
import { resolveGazetteBanner } from "./banner";
import { GAZETTE_DEFAULT_BANNER, gazetteBannerCandidate, type GazetteIssue } from "./issues";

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
    expect(resolveGazetteBanner()).toBeNull();
    expect(resolveGazetteBanner({ ...base, bannerImage: "/images/missing-gazette.png" })).toBeNull();
    expect(resolveGazetteBanner({ ...base, bannerImage: "/../secret.png" })).toBeNull();
  });
});
