import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";
import { formatMuster } from "./dates";
import { nextSessionCopy } from "./table-sessions";
import {
  askStaffMailto,
  buildSaturdayHall,
  emailAskedLine,
  hallForApp,
  hallSessionLine,
  nextHallSessionDate,
  nextPairTable,
  normalizeTimeslotId,
  seatLine,
  seatsLeftFromPlaced,
  tableRequest,
} from "./saturday-tables";

const ROOT = path.resolve(__dirname, "../../..");

describe("saturday table copy", () => {
  it("keeps Strategy's locked labels and sentences", () => {
    expect(Object.values(SATURDAY_TABLE_COPY.labels)).toEqual([
      "Saturday mornings, 8 AM to 11 AM, first game Jan 2, 2027",
      "Saturday afternoons, 1 PM to 4 PM, first game Jan 2, 2027",
      "Saturday evenings, 7 PM to 10 PM, first game Jan 2, 2027",
      "Saturday mornings, 8 AM to 11 AM, first game Jan 9, 2027",
      "Saturday afternoons, 1 PM to 4 PM, first game Jan 9, 2027",
      "Saturday evenings, 7 PM to 10 PM, first game Jan 9, 2027",
    ]);
    expect(SATURDAY_TABLE_COPY.timeHead).toEqual({
      morning: "8 AM to 11 AM",
      afternoon: "1 PM to 4 PM",
      evening: "7 PM to 10 PM",
    });
    expect(SATURDAY_TABLE_COPY.labels["morning:2027-01-02"]).toBe(
      "Saturday mornings, 8 AM to 11 AM, first game Jan 2, 2027",
    );
    expect(SATURDAY_TABLE_COPY.labels["afternoon:2027-01-02"]).toBe(
      "Saturday afternoons, 1 PM to 4 PM, first game Jan 2, 2027",
    );
    expect(SATURDAY_TABLE_COPY.subhead).toContain("Every table is 16 and up.");
    expect(SATURDAY_TABLE_COPY.subhead).not.toContain("Staff confirm every seat");
    expect(SATURDAY_TABLE_COPY.staffConfirm).toBe("Pay. Your seat is locked when payment completes.");
    expect(SATURDAY_TABLE_COPY.askedFor).toBe("You asked for {table_label}.");
    expect(SATURDAY_TABLE_COPY.yourTableLine).toBe("Your table: {table_label}.");
    expect(SATURDAY_TABLE_COPY.notSure).not.toContain("Staff will confirm your seat");
    const slotCopy = [
      ...Object.values(SATURDAY_TABLE_COPY.labels),
      ...Object.values(SATURDAY_TABLE_COPY.timeHead),
    ].join("\n");
    expect(slotCopy).not.toMatch(/\(16\+\)|\(18\+\)/);
    expect(SATURDAY_TABLE_COPY.sitTogether).toBe(
      "You'll sit together at this table. Your friend has 14 days to ENLIST.",
    );
    expect(SATURDAY_TABLE_COPY.askStaff).toBe("Ask staff");
    expect(SATURDAY_TABLE_COPY.askStaffSubject).toBe("Shieldmate seats");
    expect(SATURDAY_TABLE_COPY.askStaffEmail).toBe("empiremercenarycompany@gmail.com");
    expect(SATURDAY_TABLE_COPY.full).toBe("Full");
    expect(SATURDAY_TABLE_COPY.squadForming).toBe("Squad forming");
    const file = readFileSync(path.join(ROOT, "src/content/saturday-tables.ts"), "utf8");
    expect(file).not.toMatch(/\u2014/);
    expect(file).not.toMatch(/18\+/);
    expect(file).not.toMatch(/Empire Gym/);
    expect(file).not.toMatch(/battle master/i);
    expect(file).not.toMatch(/\bpoints?\b/i);
    expect(file).not.toMatch(/Cold Cut|Red Bull|New squad/);
  });
});

describe("slot ids", () => {
  it("maps the site daytime id onto the app afternoon id", () => {
    expect(normalizeTimeslotId("daytime")).toBe("afternoon");
    expect(normalizeTimeslotId(" DAYTIME ")).toBe("afternoon");
    expect(normalizeTimeslotId("afternoon")).toBe("afternoon");
    expect(normalizeTimeslotId("morning")).toBe("morning");
    expect(normalizeTimeslotId("evening")).toBe("evening");
    expect(normalizeTimeslotId("noon")).toBeNull();
    expect(normalizeTimeslotId("")).toBeNull();
    expect(normalizeTimeslotId("daytime:2027-01-02")).toBe("afternoon");
    expect(normalizeTimeslotId("evening:2027-01-09")).toBe("evening");
  });
});

describe("saturday hall", () => {
  const squads = [
    { id: "ccc", name: "CCC", timeslotId: "afternoon", startsOn: "2027-01-02", placed: 2 },
    { id: "rbm", name: "RBM", timeslotId: "morning", startsOn: "2027-01-02", placed: 6 },
    { id: "blank", name: "  ", timeslotId: "afternoon", startsOn: "2027-01-09", placed: 0 },
  ];

  it("shows six tables, real placed seats, and only existing squad names", () => {
    const hall = hallForApp(squads, true);
    expect(hall.map((table) => table.label)).toEqual(Object.values(SATURDAY_TABLE_COPY.labels));
    expect(hall).toHaveLength(6);
    expect(hall[0]?.squadLine).toBe("RBM");
    expect(hall[0]?.seatsLeft).toBe(0);
    expect(hall[1]?.squadLine).toBe("CCC");
    expect(hall[1]?.seatsLeft).toBe(4);
    expect(seatLine(4)).toBe("4 of 6 seats left");
    expect(hall[2]?.squadLine).toBe("Squad forming");
    expect(hall[2]?.seatsLeft).toBe(6);
    expect(seatLine(0)).toBe("Full");
    expect(hall[5]?.squadLine).toBe("Squad forming");
    expect(hall[5]?.squadId).toBeNull();
    expect(hall.every((table) => !table.label.includes(table.squadLine ?? "CCC"))).toBe(true);
  });

  it("hides squad names when the caller is outside the signed-in app", () => {
    const hall = hallForApp(squads, false);
    expect(hall.every((table) => table.squadLine === null && table.squadId === null)).toBe(true);
    expect(hall[0]?.seatsLeft).toBe(0);
    expect(hall[1]?.seatsLeft).toBe(4);
    expect(hall[2]?.seatsLeft).toBe(6);
  });

  it("does not invent a filling band or a leftover guess", () => {
    expect(seatLine(1)).toBe("1 of 6 seats left");
    expect(seatLine(2)).toBe("2 of 6 seats left");
    expect(seatLine(6)).toBe("6 of 6 seats left");
    expect(buildSaturdayHall([], true).every((table) => table.placed === 0 && table.seatsLeft === 6)).toBe(true);
  });

  it("subtracts pending holds from the seats a player sees", () => {
    expect(seatsLeftFromPlaced(4, 2)).toBe(0);
    expect(seatsLeftFromPlaced(1, 1)).toBe(4);
    expect(seatsLeftFromPlaced(0, 7)).toBe(0);
    const hall = buildSaturdayHall(
      [{ id: "one", name: "CCC", timeslotId: "evening", startsOn: "2027-01-09", placed: 2 }],
      true,
      [{ timeslotId: "evening", startsOn: "2027-01-09", pending: 4 }],
    );
    const evening = hall.find((table) => table.key === "evening:2027-01-09");
    expect(evening?.placed).toBe(2);
    expect(evening?.seatsLeft).toBe(0);
    expect(tableRequest(evening?.seatsLeft ?? 6, false)).toBe("waitlist");
  });

  it("keeps a full table selectable as a waitlist, and asks staff for a pair on one seat", () => {
    expect(tableRequest(0, false)).toBe("waitlist");
    expect(tableRequest(0, true)).toBe("waitlist");
    expect(tableRequest(1, true)).toBe("ask_staff");
    expect(tableRequest(1, false)).toBe("seat");
    expect(tableRequest(2, true)).toBe("seat");
    const hall = hallForApp(
      [{ id: "one", name: "CCC", timeslotId: "morning", startsOn: "2027-01-02", placed: 5 }],
      true,
    );
    expect(hall.filter((table) => table.seatsLeft === 0)).toHaveLength(0);
    expect(hall).toHaveLength(6);
    const next = nextPairTable(hall, hall[0]!.key);
    expect(next?.seatsLeft).toBeGreaterThanOrEqual(2);
    expect(next?.key).not.toBe(hall[0]?.key);
  });

  it("opens mail for Ask staff with the subject and the table label", () => {
    const label = SATURDAY_TABLE_COPY.labels["afternoon:2027-01-02"];
    const href = askStaffMailto(label);
    expect(href.startsWith("mailto:empiremercenarycompany@gmail.com?")).toBe(true);
    expect(href).toContain(`subject=${encodeURIComponent("Shieldmate seats")}`);
    expect(href).toContain(`body=${encodeURIComponent(label)}`);
    expect(decodeURIComponent(href)).not.toContain("18+");
  });

  it("picks the next hall date the schedule list already shows", () => {
    const starts = hallForApp([], false).map((table) => table.startsOn);
    expect(nextHallSessionDate(starts, "2026-11-30")).toBe("2027-01-02");
    expect(nextHallSessionDate(starts, "2027-01-02")).toBe("2027-01-02");
    expect(nextHallSessionDate(starts, "2027-01-03")).toBe("2027-01-09");
    expect(nextHallSessionDate(starts, "2027-01-09T18:00:00")).toBe("2027-01-09");
    expect(nextHallSessionDate(starts, "2027-01-10")).toBeNull();
    expect(nextHallSessionDate(["not-a-date", ""], "2026-11-30")).toBeNull();
    expect(hallSessionLine("2027-01-02")).toBe(`Saturday, ${SATURDAY_TABLE_COPY.dateHead["2027-01-02"]}`);
    expect(hallSessionLine("2027-01-09")).toBe(`Saturday, ${SATURDAY_TABLE_COPY.dateHead["2027-01-09"]}`);
    expect(hallSessionLine("2028-06-03")).toBe(`${formatMuster("2028-06-03")}, 2028`);
    expect(nextSessionCopy(hallSessionLine("2027-01-02"))).toBe("Next session: Saturday, Jan 2, 2027");
    const schedule = readFileSync(path.join(ROOT, "src/app/schedule/page.tsx"), "utf8");
    expect(schedule).toContain("nextHallSessionDate");
    expect(schedule).toContain("hall.map((table) => table.startsOn)");
    expect(schedule).toContain("viewer.userId");
    expect(schedule).not.toContain("January 2, 2027");
    expect(schedule).not.toContain("Jan 2, 2027");
  });

  it("uses the locked email sentence", () => {
    expect(emailAskedLine("Saturday evenings, 7 PM to 10 PM, first game Jan 9, 2027")).toBe(
      "You asked for Saturday evenings, 7 PM to 10 PM, first game Jan 9, 2027, at Empire Strength and Fitness, 1539 E Piper St, Idaho Falls. Your squad is set by the session time you choose. Pay. Your seat is locked when payment completes.",
    );
  });
});
