import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

function read(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("search-engine indexing protection", () => {
  it("marks every HTML page noindex, nofollow in the root layout metadata", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("robots: { index: false, follow: false }");
  });

  it("sends X-Robots-Tag noindex, nofollow on every path", async () => {
    const headers = await nextConfig.headers?.();
    const catchAll = headers?.find((entry) => entry.source === "/:path*");
    expect(catchAll?.headers).toEqual(
      expect.arrayContaining([{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
    );
  });

  it("disallows every crawler in robots.txt", () => {
    expect(read("public/robots.txt")).toBe("User-agent: *\nDisallow: /\n");
  });
});
