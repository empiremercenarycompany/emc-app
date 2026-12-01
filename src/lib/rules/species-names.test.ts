import { describe, expect, it } from "vitest";
import { INFERNI_SINGULAR, PENDING_NAMES } from "./pending-names";
import { speciesLabel } from "./species-names";

describe("species labels", () => {
  it("shows Seraph and Inferni", () => {
    expect(speciesLabel("aasimar")).toBe("Seraph");
    expect(speciesLabel("tiefling")).toBe("Inferni");
    expect(speciesLabel("human", "Human")).toBe("Human");
    expect(INFERNI_SINGULAR).toBe("Infernus");
    expect(PENDING_NAMES.find((row) => row.id === "aasimar")?.displayName).toBe("Seraph");
    expect(PENDING_NAMES.find((row) => row.id === "tiefling")?.displayName).toBe("Inferni");
    expect(PENDING_NAMES.some((row) => row.pendingRename)).toBe(false);
  });
});
