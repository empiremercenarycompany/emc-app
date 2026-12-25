import { describe, expect, it } from "vitest";
import {
  GAZETTE_FRAMING,
  GAZETTE_ISSUES,
  GAZETTE_UNNAMED_CREDIT,
  formatGazetteDate,
  gazetteCredit,
  gazettePublicText,
  getGazetteArchive,
  getGazetteIssue,
  getLatestPublishedIssue,
  getUpcomingIssue,
  type GazetteIssue,
} from "./issues";

const published: GazetteIssue = {
  slug: "issue-1",
  issueNumber: 1,
  publishedDate: "2026-12-27",
  title: "Issue 1",
  subtitle: "Sunday edition",
  editor: "Approved Editor",
  reporter: "Approved Correspondent",
  sections: [{ paragraphs: ["Approved Sunday copy."] }],
  status: "published",
};

const upcoming: GazetteIssue = {
  slug: "issue-2",
  issueNumber: 2,
  publishedDate: "2027-01-03",
  title: "Issue 2",
  subtitle: "Next Sunday",
  sections: [{ paragraphs: ["Held for Sunday."] }],
  status: "upcoming",
};

describe("gazette issue helpers", () => {
  it("lists Issue 1 as the published New Year edition", () => {
    expect(getLatestPublishedIssue()?.slug).toBe("issue-1");
    expect(getLatestPublishedIssue()?.status).toBe("published");
    expect(getLatestPublishedIssue()?.publishedDate).toBe("2026-12-27");
    expect(getUpcomingIssue()).toBeNull();
    expect(getGazetteArchive().map((issue) => issue.slug)).toEqual(["issue-1"]);
    expect(getGazetteIssue("issue-1")?.issueNumber).toBe(1);
    expect(getGazetteIssue("missing")).toBeNull();
  });

  it("returns the latest published issue and the next upcoming Sunday", () => {
    const issues = [upcoming, published];
    expect(getLatestPublishedIssue(issues)?.slug).toBe("issue-1");
    expect(getUpcomingIssue(issues)?.slug).toBe("issue-2");
    expect(getGazetteArchive(issues).map((issue) => issue.issueNumber)).toEqual([2, 1]);
  });

  it("formats a Sunday publication date and keeps unnamed credits honest", () => {
    expect(formatGazetteDate("2026-12-27")).toBe("Sunday, December 27, 2026");
    expect(gazetteCredit(undefined)).toBe(GAZETTE_UNNAMED_CREDIT);
    expect(gazetteCredit("  ")).toBe(GAZETTE_UNNAMED_CREDIT);
    expect(gazetteCredit("Approved Editor")).toBe("Approved Editor");
  });

  it("publishes Issue 1 with approved credits, banner, and no em dashes", () => {
    const issue = GAZETTE_ISSUES[0];
    expect(issue?.status).toBe("published");
    expect(issue?.title).toBe("Citadel Affair Settled as Order Draws Down in Bleakspire");
    expect(issue?.subtitle).toBe("Issue No. 1 (New Year's Edition)");
    expect(issue?.editor).toBe("Vaelen Orr");
    expect(issue?.reporter).toBe("Tamsin Reed");
    expect(issue?.bannerImage).toBe("/images/gazette-banner.jpg");
    const text = gazettePublicText();
    expect(text).toContain(GAZETTE_FRAMING);
    expect(text).toContain("Vaelen Orr");
    expect(text).toContain("Tamsin Reed");
    expect(text).toContain("Chief Liaison of Bleakspire");
    expect(text).toContain("The upheaval at the Alchemist Citadel has come to a close, and Bleakspire enters the new year under a quieter arrangement than it has known in some time.");
    expect(text).toContain("Vaelen Orr, Editor");
    expect(text).toContain("/images/gazette-banner.jpg");
    expect(gazetteCredit(issue?.editor)).toBe("Vaelen Orr");
    expect(gazetteCredit(issue?.reporter)).toBe("Tamsin Reed");
    expect(text).not.toMatch(/\bToten\b/i);
    expect(text).not.toContain("\u2014");
    expect(text).not.toMatch(/@/);
    expect(text.toLowerCase()).not.toContain("todo");
  });
});
