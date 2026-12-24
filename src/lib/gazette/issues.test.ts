import { describe, expect, it } from "vitest";
import {
  GAZETTE_FIRST_ISSUE_NOTICE,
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
  it("lists Issue 1 as the upcoming Sunday edition before it is published", () => {
    expect(getLatestPublishedIssue()).toBeNull();
    expect(getUpcomingIssue()?.slug).toBe("issue-1");
    expect(getUpcomingIssue()?.publishedDate).toBe("2026-12-27");
    expect(getUpcomingIssue()?.status).toBe("upcoming");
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

  it("keeps Issue 1 free of invented credits and unapproved lore", () => {
    const issue = GAZETTE_ISSUES[0];
    expect(issue?.editor).toBeUndefined();
    expect(issue?.reporter).toBeUndefined();
    const text = gazettePublicText();
    expect(text).toContain(GAZETTE_FRAMING);
    expect(text).toContain(GAZETTE_FIRST_ISSUE_NOTICE);
    expect(text).not.toMatch(/Saffron/i);
    expect(text).not.toMatch(/\bToten\b/i);
    expect(text).not.toContain("\u2014");
    expect(text).not.toMatch(/@/);
    expect(text.toLowerCase()).not.toContain("todo");
  });
});
