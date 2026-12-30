import { describe, expect, it } from "vitest";
import { authorizeDmPrepIntakeRequest, dmPrepIntakeSecretMatches } from "./secret";

describe("prep intake secret", () => {
  it("fails closed when the secret is unset or short", () => {
    const previous = process.env.EMC_DM_PREP_INTAKE_SECRET;
    delete process.env.EMC_DM_PREP_INTAKE_SECRET;
    const missing = authorizeDmPrepIntakeRequest(new Request("http://local/api/dm/prep-intake", { method: "POST" }));
    expect(missing).toEqual({ ok: false, status: 503, error: "Prep intake is not configured." });
    process.env.EMC_DM_PREP_INTAKE_SECRET = "short";
    const short = authorizeDmPrepIntakeRequest(
      new Request("http://local/api/dm/prep-intake", { method: "POST", headers: { authorization: "Bearer short" } }),
    );
    expect(short.ok).toBe(false);
    if (previous == null) delete process.env.EMC_DM_PREP_INTAKE_SECRET;
    else process.env.EMC_DM_PREP_INTAKE_SECRET = previous;
  });

  it("rejects a missing or wrong bearer", () => {
    const previous = process.env.EMC_DM_PREP_INTAKE_SECRET;
    process.env.EMC_DM_PREP_INTAKE_SECRET = "prep-intake-secret";
    const missing = authorizeDmPrepIntakeRequest(new Request("http://local/api/dm/prep-intake", { method: "POST" }));
    expect(missing).toEqual({ ok: false, status: 401, error: "Unauthorized" });
    const wrong = authorizeDmPrepIntakeRequest(
      new Request("http://local/api/dm/prep-intake", {
        method: "POST",
        headers: { authorization: "Bearer not-the-secret-value" },
      }),
    );
    expect(wrong).toEqual({ ok: false, status: 401, error: "Unauthorized" });
    expect(dmPrepIntakeSecretMatches("prep-intake-secret", "prep-intake-secret")).toBe(true);
    if (previous == null) delete process.env.EMC_DM_PREP_INTAKE_SECRET;
    else process.env.EMC_DM_PREP_INTAKE_SECRET = previous;
  });
});
