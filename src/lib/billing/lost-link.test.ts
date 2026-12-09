import { describe, expect, it } from "vitest";
import { lostLinkNote } from "./lost-link";

describe("lost checkout link", () => {
  it("always leaves a way to pay, without naming who enlisted", () => {
    const sent = lostLinkNote(true);
    const held = lostLinkNote(false);
    expect(sent).toContain("If a checkout is open for that email");
    expect(sent).toContain("empiremercenarycompany@gmail.com");
    expect(held).toContain("Write to empiremercenarycompany@gmail.com");
    for (const text of [sent, held]) {
      expect(text).not.toContain("\u2014");
      expect(text).not.toContain("18+");
      expect(text.toLowerCase()).not.toContain("cadence");
    }
  });
});
