import { describe, expect, it } from "vitest";
import { loadPlayerLore } from "@/lib/wanderlust/lore-load";
import { loreSourceUrl, parseLoreBundle, playerLore, type LoreBundle } from "@/lib/wanderlust/lore";

const DM_BODY = "DM ONLY EXAMPLE";

function bundle(): LoreBundle {
  return {
    sections: [
      { id: "places", title: "Example Section", summary: "Example summary.", visibility: "player", order: 2 },
      { id: "notes", title: "Example Notes", summary: "Example notes summary.", visibility: "dm", order: 1 },
      { id: "open", title: "Example Open", summary: "Example open summary.", visibility: "player", order: 1 },
    ],
    articles: [
      {
        id: "page-a",
        sectionId: "places",
        title: "Example Article",
        summary: "Example article summary.",
        body: "Example body.",
        visibility: "player",
        order: 1,
      },
      {
        id: "page-hidden",
        sectionId: "places",
        title: "Example Hidden",
        summary: "Example hidden summary.",
        body: DM_BODY,
        visibility: "dm",
        order: 2,
      },
      {
        id: "page-under-dm",
        sectionId: "notes",
        title: "Example Buried",
        summary: "Example buried summary.",
        body: "Example buried body.",
        visibility: "player",
        order: 1,
      },
      {
        id: "page-bad",
        sectionId: "open",
        title: "Example Unknown",
        summary: "Example unknown summary.",
        body: "Example unknown body.",
        visibility: "staff" as "player",
        order: 1,
      },
    ],
  };
}

describe("player lore filter", () => {
  it("keeps player pages and drops dm pages, including a player page under a dm section", () => {
    const view = playerLore(bundle());
    expect(view.sections.map((section) => section.title)).toEqual(["Example Open", "Example Section"]);
    expect(view.articles.map((article) => article.title)).toEqual(["Example Article"]);
    expect(view.articles[0]?.body).toBe("Example body.");
    const packed = JSON.stringify(view);
    expect(packed).not.toContain(DM_BODY);
    expect(packed).not.toContain("Example Hidden");
    expect(packed).not.toContain("Example Buried");
    expect(packed).not.toContain("Example Notes");
    expect(packed).not.toContain("Example Unknown");
    expect(packed).not.toContain('"dm"');
  });

  it("drops a row whose visibility is not player or dm", () => {
    const parsed = parseLoreBundle({
      sections: [
        { id: "open", title: "Example Section", summary: "Example summary.", visibility: "player", order: 1 },
        { id: "other", title: "Example Other", summary: "Example other summary.", visibility: "staff", order: 2 },
      ],
      articles: [
        {
          id: "page-a",
          sectionId: "open",
          title: "Example Article",
          summary: "Example article summary.",
          body: "Example body.",
          visibility: "player",
        },
        {
          id: "page-b",
          sectionId: "open",
          title: "Example Secret",
          summary: "Example secret summary.",
          body: DM_BODY,
          visibility: "private",
        },
      ],
    });
    expect(parsed?.sections.map((section) => section.id)).toEqual(["open"]);
    expect(parsed?.articles).toHaveLength(1);
    expect(JSON.stringify(playerLore(parsed!))).not.toContain(DM_BODY);
  });
});

describe("lore source", () => {
  it("stays empty when no URL is set and does not fetch", async () => {
    expect(loreSourceUrl({ NODE_ENV: "test" })).toEqual({ kind: "unset" });
    expect(loreSourceUrl({ NODE_ENV: "test", WANDERLUST_LORE_URL: "http://example.test/lore.json" })).toEqual({
      kind: "invalid",
    });
    expect(loreSourceUrl({ NODE_ENV: "test", WANDERLUST_LORE_URL: "file:///tmp/lore.json" })).toEqual({
      kind: "invalid",
    });
    let called = false;
    const empty = await loadPlayerLore({ NODE_ENV: "test" }, async () => {
      called = true;
      return new Response("nope");
    });
    expect(empty).toEqual({ status: "empty" });
    expect(called).toBe(false);
  });

  it("returns only player pages from a configured https source", async () => {
    const payload = {
      sections: bundle().sections,
      articles: bundle().articles.map((article) => ({ ...article })),
    };
    const result = await loadPlayerLore({ NODE_ENV: "test", WANDERLUST_LORE_URL: "https://example.test/lore.json" }, async () => {
      return new Response(JSON.stringify(payload), { status: 200 });
    });
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.articles.map((article) => article.id)).toEqual(["page-a"]);
    expect(JSON.stringify(result)).not.toContain(DM_BODY);
  });

  it("does not pass a bad document through", async () => {
    const bad = await loadPlayerLore({ NODE_ENV: "test", WANDERLUST_LORE_URL: "https://example.test/lore.json" }, async () => {
      return new Response("not json", { status: 200 });
    });
    expect(bad).toEqual({ status: "unreadable" });
    const missing = await loadPlayerLore({ NODE_ENV: "test", WANDERLUST_LORE_URL: "https://example.test/lore.json" }, async () => {
      return new Response("{}", { status: 404 });
    });
    expect(missing).toEqual({ status: "unreadable" });
  });
});
