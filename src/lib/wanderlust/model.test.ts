import { describe, expect, it } from "vitest";
import { seatsLeftFromPlaced } from "@/lib/rules/saturday-tables";
import { WANDERLUST_FIXTURES, materializeTables, parseMockState } from "@/lib/wanderlust/fixtures";
import {
  assessClaim,
  assessNewTable,
  assessRelease,
  isUpcoming,
  publicTables,
  tablesHeldBy,
  seatsLeft,
  seatsLeftLine,
  tablePhase,
  withClaim,
  withoutClaim,
  type WanderlustTable,
} from "@/lib/wanderlust/model";
import { formatTableWhen, isUuid, zonedTimeToUtc } from "@/lib/wanderlust/time";

const NOW = new Date("2026-12-14T18:00:00.000Z");

function tables(): WanderlustTable[] {
  return materializeTables({ claims: [], added: [], cancelledIds: [] });
}

describe("wanderlust seat counts", () => {
  it("matches the Company floor when the capacity is 6", () => {
    expect(seatsLeft(6, 0)).toBe(seatsLeftFromPlaced(0));
    expect(seatsLeft(6, 2)).toBe(seatsLeftFromPlaced(2));
    expect(seatsLeft(6, 6)).toBe(seatsLeftFromPlaced(6));
    expect(seatsLeft(6, 9)).toBe(0);
    expect(seatsLeft(5, 2)).toBe(3);
  });

  it("lists upcoming sample tables with seats left and hides cancelled or past rows", () => {
    const listed = publicTables(tables(), NOW, null, formatTableWhen);
    expect(listed.map((row) => row.title)).toEqual([
      "Placeholder table A",
      "Placeholder table B",
      "Placeholder table C",
    ]);
    expect(listed.map((row) => row.seatsLeft)).toEqual([3, 1, 0]);
    expect(listed[0]?.seatsLine).toBe("3 seats left");
    expect(listed[1]?.seatsLine).toBe("1 seat left");
    expect(listed[2]?.seatsLine).toBe(seatsLeftLine(0));
    expect(listed[0]?.date).toBe("Saturday, Jan 9, 2027");
    expect(listed[0]?.time).toBe("9:00 AM to 12:00 PM");
    expect(listed.every((row) => row.viewerHolds)).toBe(false);
  });

  it("reads a Denver wall time as the matching UTC instant", () => {
    expect(zonedTimeToUtc("2027-01-09", "09:00")?.toISOString()).toBe("2027-01-09T16:00:00.000Z");
    expect(zonedTimeToUtc("2027-01-09", "12:00")?.toISOString()).toBe("2027-01-09T19:00:00.000Z");
    expect(zonedTimeToUtc("nope", "09:00")).toBeNull();
  });
});

describe("wanderlust claims", () => {
  it("claims one seat, refuses a second claim, and refuses a full table", () => {
    const open = tables().find((row) => row.title === "Placeholder table A");
    const full = tables().find((row) => row.title === "Placeholder table C");
    if (!open || !full) throw new Error("missing sample table");
    const first = assessClaim({ table: open, userKey: "sample", ageConfirmed: true, now: NOW });
    expect(first).toEqual({ ok: true, seatsLeft: 2 });
    const held = withClaim(open, "sample");
    expect(assessClaim({ table: held, userKey: "sample", ageConfirmed: true, now: NOW })).toEqual({
      ok: false,
      reason: "already",
    });
    expect(assessClaim({ table: held, userKey: "00000000-0000-4000-8000-0000000000b1", ageConfirmed: true, now: NOW }).ok).toBe(
      true,
    );
    expect(assessClaim({ table: full, userKey: "sample", ageConfirmed: true, now: NOW })).toEqual({
      ok: false,
      reason: "full",
    });
    expect(assessClaim({ table: open, userKey: "sample", ageConfirmed: false, now: NOW })).toEqual({
      ok: false,
      reason: "age",
    });
  });

  it("refuses a past table, a cancelled table, and a release the person does not hold", () => {
    const past = tables().find((row) => row.title === "Placeholder table E");
    const cancelled = tables().find((row) => row.title === "Placeholder table D");
    if (!past || !cancelled) throw new Error("missing sample table");
    expect(isUpcoming(past, NOW)).toBe(false);
    expect(tablePhase(past, NOW)).toBe("started");
    expect(tablePhase(cancelled, NOW)).toBe("cancelled");
    expect(assessClaim({ table: past, userKey: "sample", ageConfirmed: true, now: NOW }).ok).toBe(false);
    expect(assessClaim({ table: cancelled, userKey: "sample", ageConfirmed: true, now: NOW })).toEqual({
      ok: false,
      reason: "closed",
    });
    expect(assessRelease({ table: past, userKey: "sample" })).toEqual({ ok: false, reason: "not_yours" });
    const held = withClaim(past, "sample");
    expect(assessRelease({ table: held, userKey: "sample" })).toEqual({ ok: true });
    expect(withoutClaim(held, "sample").claimedBy.includes("sample")).toBe(false);
  });

  it("accepts a future table and rejects a bad seat count", () => {
    const made = assessNewTable(
      { title: "  Placeholder table F  ", date: "2027-02-06", start: "09:00", end: "12:00", capacity: "5" },
      NOW,
      "00000000-0000-4000-8000-0000000000c1",
    );
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.table.title).toBe("Placeholder table F");
    expect(made.table.startsAt).toBe("2027-02-06T16:00:00.000Z");
    expect(isUuid(made.table.id)).toBe(true);
    expect(assessNewTable({ title: "", date: "2027-02-06", start: "09:00", end: "12:00", capacity: "5" }, NOW, made.table.id).ok).toBe(
      false,
    );
    expect(
      assessNewTable({ title: "Placeholder", date: "2027-02-06", start: "09:00", end: "12:00", capacity: "0" }, NOW, made.table.id),
    ).toEqual({ ok: false, reason: "capacity" });
  });

  it("lists only the seats one person holds", () => {
    const rows = tables();
    const open = rows.find((row) => row.title === "Placeholder table A");
    if (!open) throw new Error("missing sample table");
    const held = rows.map((row) => (row.id === open.id ? withClaim(row, "sample") : row));
    expect(tablesHeldBy(held, "sample").map((row) => row.id)).toEqual([open.id]);
    expect(tablesHeldBy(held, "00000000-0000-4000-8000-0000000000b1")).toEqual([]);
    expect(tablesHeldBy(held, null)).toEqual([]);
  });

  it("ignores a broken sample cookie", () => {
    expect(parseMockState("not json")).toEqual({ claims: [], added: [], cancelledIds: [] });
    expect(parseMockState(undefined)).toEqual({ claims: [], added: [], cancelledIds: [] });
    const parsed = parseMockState(
      JSON.stringify({
        claims: [{ tableId: WANDERLUST_FIXTURES[0]?.id, userKey: "sample" }, { tableId: 4 }],
        added: [],
        cancelledIds: ["00000000-0000-4000-8000-0000000000a4"],
      }),
    );
    expect(parsed.claims).toEqual([{ tableId: WANDERLUST_FIXTURES[0]?.id, userKey: "sample" }]);
    const rows = materializeTables(parsed);
    const first = rows.find((row) => row.id === WANDERLUST_FIXTURES[0]?.id);
    expect(first?.claimedBy.includes("sample")).toBe(true);
    expect(publicTables(rows, NOW, "sample", formatTableWhen)[0]?.viewerHolds).toBe(true);
    expect(publicTables(rows, NOW, "sample", formatTableWhen)[0]?.seatsLeft).toBe(2);
  });
});
