import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHARACTER_SHEET_COLUMNS, CHARACTER_VIEWER_COLUMNS } from "./character-columns";

function read(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("player tab loads", () => {
  it("keeps sheet JSON off the shared viewer character read", () => {
    expect(CHARACTER_VIEWER_COLUMNS).not.toContain("sheet");
    expect(CHARACTER_VIEWER_COLUMNS).not.toContain("play");
    expect(CHARACTER_VIEWER_COLUMNS).not.toContain("notes");
    expect(CHARACTER_SHEET_COLUMNS).toContain("sheet");
    expect(CHARACTER_SHEET_COLUMNS).toContain("play");
    expect(read("src/lib/company.ts")).toContain("CHARACTER_VIEWER_COLUMNS");
    expect(read("src/lib/company.ts")).not.toContain('from("characters").select("*")');
  });

  it("dedupes auth, the Supabase client, and the Sirath book per request", () => {
    expect(read("src/lib/company.ts")).toContain("export const loadViewer = cache(loadViewerOnce)");
    expect(read("src/lib/supabase/server.ts")).toContain("export const createClient = cache(");
    expect(read("src/lib/supabase/server.ts")).toContain("export const getAuthUser = cache(");
    expect(read("src/lib/sirath/load.ts")).toContain("const loadSirathBook = cache(");
  });

  it("loads each main tab with Promise.all instead of a query waterfall", () => {
    for (const file of [
      "src/app/page.tsx",
      "src/app/work/page.tsx",
      "src/app/missions/page.tsx",
      "src/app/goals/page.tsx",
      "src/app/character/page.tsx",
    ]) {
      expect(read(file)).toContain("Promise.all");
    }
  });

  it("gives each bottom-bar tab a loading skeleton", () => {
    for (const file of [
      "src/app/loading.tsx",
      "src/app/work/loading.tsx",
      "src/app/missions/loading.tsx",
      "src/app/goals/loading.tsx",
      "src/app/character/loading.tsx",
      "src/app/world/loading.tsx",
    ]) {
      expect(read(file)).toContain("TabLoading");
    }
  });

  it("lets the page render while the Sirath badge loads", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("SiteNavWithBadge");
    expect(layout).toContain("<Suspense");
    const root = layout.slice(layout.indexOf("export default async function RootLayout"));
    expect(root).toContain("const viewer = await loadViewer()");
    expect(root).not.toContain("await loadSirathBadge");
  });
});
