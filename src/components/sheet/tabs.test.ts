import { describe, expect, it } from "vitest";
import { sheetTabId, sheetTabIndex } from "./tabs";

describe("sheet tabs", () => {
  it("opens the matching view for old and new query names", () => {
    expect(sheetTabId(sheetTabIndex("overview"))).toBe("stats");
    expect(sheetTabId(sheetTabIndex("skills"))).toBe("stats");
    expect(sheetTabId(sheetTabIndex("story"))).toBe("features");
    expect(sheetTabId(sheetTabIndex("progress"))).toBe("growth");
    expect(sheetTabId(sheetTabIndex("actions"))).toBe("actions");
    expect(sheetTabId(sheetTabIndex("spells"))).toBe("spells");
    expect(sheetTabId(sheetTabIndex("gear"))).toBe("inventory");
    expect(sheetTabId(sheetTabIndex("downtime"))).toBe("downtime");
    expect(sheetTabId(sheetTabIndex(""))).toBe("stats");
  });
});
