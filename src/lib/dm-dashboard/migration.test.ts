import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(path.join(__dirname, "../../../supabase/migrations/20261230234500_dm_live_dashboard.sql"), "utf8");

describe("live dashboard migration", () => {
  it("keeps prep private and fail-closed", () => {
    expect(sql).toContain("create table public.dm_dashboard_versions");
    expect(sql).toContain("dm_prep_intake_runtime");
    expect(sql).toContain("public.is_dm() or public.is_admin()");
    expect(sql).toContain("dashboard_scene_key");
    expect(sql).toContain("as restrictive");
    expect(sql).toContain("grant execute on function public.dm_prep_intake");
    expect(sql).toContain("to anon, authenticated");
    expect(sql).not.toMatch(/grant select[^;]*dm_dashboard_versions[^;]*anon/i);
  });
});
