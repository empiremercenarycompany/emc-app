import { describe, expect, it } from "vitest";
import {
  dndBeyondUrl,
  httpsUrl,
  lootExportCsv,
  lootExportJson,
  lootExportRowFromRecord,
  parseLootBatches,
} from "./session-loot";

const sample = lootExportRowFromRecord({
  batch: {
    id: "11111111-1111-4111-8111-111111111111",
    session_slug: "lantern-ford-2026-12-12",
    session_date: "2026-12-12",
    title: "The Lantern Ford",
  },
  line: {
    id: "22222222-2222-4222-8222-222222222222",
    line_key: "01-rope",
    kind: "item",
    item_name: "Silk rope",
    quantity: 1,
    coin_kind: "loot",
    owner_type: "squad",
    squad_id: "33333333-3333-4333-8333-333333333333",
    applied_ref: "44444444-4444-4444-8444-444444444444",
    status: "applied",
    source_quote: "The squad recovered a coil of silk rope.",
    award_quote: "Take the rope. The ford is slick.",
    award_time: "1:12:04",
    acceptance_quote: "I have it.",
    acceptance_time: "1:12:20",
    image_url: "https://example.test/silk-rope.png",
    dndbeyond_url: "https://www.dndbeyond.com/equipment/fictional-silk-rope",
    dndbeyond_kind: "homebrew",
  },
  ownerName: "North Watch",
});

describe("session loot export", () => {
  it("keeps stable ids in CSV and JSON", () => {
    const csv = lootExportCsv([sample]);
    const json = lootExportJson([sample]);
    expect(csv).toContain("line_id");
    expect(csv).toContain("22222222-2222-4222-8222-222222222222");
    expect(csv).toContain("lantern-ford-2026-12-12");
    expect(JSON.parse(json)[0].line_id).toBe("22222222-2222-4222-8222-222222222222");
    expect(JSON.parse(json)[0].applied_ref).toBe("44444444-4444-4444-8444-444444444444");
    expect(JSON.parse(json)[0].award_quote).toBe("Take the rope. The ford is slick.");
    expect(csv).toContain("https://www.dndbeyond.com/equipment/fictional-silk-rope");
  });

  it("accepts https image links and dndbeyond.com only", () => {
    expect(httpsUrl("https://example.test/silk-rope.png")).toBe(true);
    expect(httpsUrl("http://example.test/silk-rope.png")).toBe(false);
    expect(dndBeyondUrl("https://www.dndbeyond.com/equipment/fictional-silk-rope")).toBe(true);
    expect(dndBeyondUrl("https://example.test/not-beyond")).toBe(false);
    expect(
      parseLootBatches(
        JSON.stringify({
          session_slug: "lantern-ford-2026-12-12",
          session_date: "2026-12-12",
          lines: [{ line_key: "01", kind: "item", item_name: "Silk rope", image_url: "http://example.test/rope.png" }],
        }),
      ),
    ).toEqual({ error: "Image URL must use https." });
  });

  it("accepts one batch or an array", () => {
    const one = parseLootBatches(
      JSON.stringify({ session_slug: "lantern-ford-2026-12-12", session_date: "2026-12-12", lines: [] }),
    );
    const many = parseLootBatches(
      JSON.stringify([{ session_slug: "lantern-ford-2026-12-12", session_date: "2026-12-12", lines: [] }]),
    );
    expect("batches" in one && one.batches).toHaveLength(1);
    expect("batches" in many && many.batches).toHaveLength(1);
    expect(parseLootBatches("{")).toEqual({ error: "That is not valid JSON." });
  });
});
