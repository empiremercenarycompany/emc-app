import { afterEach, describe, expect, it, vi } from "vitest";
import {
  authorizeSiteSeatHoldRequest,
  siteSeatHoldSecretMatches,
} from "@/lib/billing/site-seat-hold-secret";

describe("site seat hold secret", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails closed when the secret is unset", () => {
    vi.stubEnv("EMC_SITE_SEAT_HOLD_SECRET", "");
    const request = new Request("https://app.example/api/site-seat-holds/reserve", {
      method: "POST",
      headers: { authorization: "Bearer anything-at-all-16" },
    });
    expect(authorizeSiteSeatHoldRequest(request)).toEqual({
      ok: false,
      status: 503,
      error: "Seat holds are not configured.",
    });
  });

  it("accepts the matching bearer secret and rejects a wrong one", () => {
    vi.stubEnv("EMC_SITE_SEAT_HOLD_SECRET", "site-hold-secret-ok");
    expect(siteSeatHoldSecretMatches("site-hold-secret-ok", "site-hold-secret-ok")).toBe(true);
    expect(siteSeatHoldSecretMatches("site-hold-secret-no", "site-hold-secret-ok")).toBe(false);
    const good = new Request("https://app.example/api/site-seat-holds/get", {
      method: "POST",
      headers: { authorization: "Bearer site-hold-secret-ok" },
    });
    const bad = new Request("https://app.example/api/site-seat-holds/get", {
      method: "POST",
      headers: { authorization: "Bearer wrong-secret-value" },
    });
    expect(authorizeSiteSeatHoldRequest(good).ok).toBe(true);
    expect(authorizeSiteSeatHoldRequest(bad)).toEqual({ ok: false, status: 401, error: "Unauthorized" });
  });
});
