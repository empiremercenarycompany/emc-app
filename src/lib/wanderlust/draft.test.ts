import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { wanderlustDbMessage } from "@/lib/wanderlust/db";

const ROOT = path.resolve(__dirname, "../../..");
const DRAFT = path.join(ROOT, "supabase/drafts/wanderlust/DRAFT_NOT_APPLIED_wanderlust_tables.sql");

function filesUnder(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) found.push(...filesUnder(full));
    else found.push(full);
  }
  return found;
}

const BANNED = [
  /\u2014/,
  /\u2013/,
  /18\+/,
  /\$\d/,
  /alexandria/i,
  /aligher/i,
  /jadross/i,
  /valthar/i,
  /bleakspire/i,
  /sirath/i,
  /go forth/i,
  /testimonial/i,
  /service_role/i,
  /@example\./i,
];

describe("wanderlust copy", () => {
  it("marks the draft as placeholder and keeps the age line at 16 and up", () => {
    expect(WANDERLUST_COPY.placeholder.startsWith("Placeholder.")).toBe(true);
    expect(WANDERLUST_COPY.scheduleLede.startsWith("Placeholder.")).toBe(true);
    expect(WANDERLUST_COPY.age).toBe("Ages 16 and up.");
    const text = Object.values(WANDERLUST_COPY).join("\n");
    for (const pattern of BANNED) expect(text).not.toMatch(pattern);
  });

  it("keeps database errors on the draft sentences", () => {
    expect(wanderlustDbMessage("Confirm you are 16 or older.")).toBe(WANDERLUST_COPY.ageRequired);
    expect(wanderlustDbMessage('relation "public.wanderlust_tables" does not exist')).toBe(WANDERLUST_COPY.dbNotApplied);
    expect(wanderlustDbMessage("duplicate key value violates unique constraint")).toBe(WANDERLUST_COPY.couldNot);
    expect(wanderlustDbMessage("Tell your coach in person.")).toBe(WANDERLUST_COPY.couldNot);
  });
});

describe("wanderlust draft schema", () => {
  it("stays out of the applied migration list", () => {
    const sql = readFileSync(DRAFT, "utf8");
    expect(sql.startsWith("-- DRAFT. NOT APPLIED.")).toBe(true);
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("force row level security");
    const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((match) => match[1]);
    expect(tables).toEqual(["wanderlust_tables", "wanderlust_members", "wanderlust_claims"]);
    expect(sql).not.toMatch(/alter table public\.(?!wanderlust_)/);
    expect(sql).not.toMatch(/drop table/i);
    expect(sql).not.toContain("public.profiles");
    expect(sql).not.toContain("public.characters");
    expect(sql).not.toContain("public.player_intake");
    expect(sql).not.toContain("public.guilds");
    for (const pattern of BANNED) expect(sql).not.toMatch(pattern);
    const runner = readFileSync(path.join(ROOT, "scripts/test-rls.sh"), "utf8");
    expect(runner).not.toContain("wanderlust");
    expect(runner).toContain("supabase/migrations/*.sql");
    const migrations = readdirSync(path.join(ROOT, "supabase/migrations"));
    expect(migrations.some((name) => name.includes("wanderlust"))).toBe(false);
  });

  it("does not put the draft copy on Company pages", () => {
    const sources = [
      ...filesUnder(path.join(ROOT, "src/lib/wanderlust")).filter((file) => !file.endsWith(".test.ts")),
      ...filesUnder(path.join(ROOT, "src/app/(wanderlust)")),
      DRAFT,
    ];
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      for (const pattern of BANNED) {
        expect(text, file).not.toMatch(pattern);
      }
    }
    const layout = readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layout.indexOf("isWanderlustPath")).toBeGreaterThan(-1);
    expect(layout.indexOf("isWanderlustPath")).toBeLessThan(layout.indexOf("loadViewer("));
    const gate = readFileSync(path.join(ROOT, "src/app/(wanderlust)/wanderlust/layout.tsx"), "utf8");
    expect(gate).toContain("wanderlustMvpEnabled");
    expect(gate).toContain("notFound");
    const middleware = readFileSync(path.join(ROOT, "src/middleware.ts"), "utf8");
    expect(middleware).toContain("wanderlustRequestAllowed");
    expect(middleware).toContain("status: 404");
  });
});
