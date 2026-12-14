import { afterEach, describe, expect, it, vi } from "vitest";
import { readResumeToken, resumeRateAllows, signResumeToken } from "./resume-token";

describe("checkout resume tokens", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("round trips an email and rejects a tampered or expired token", () => {
    vi.stubEnv("EMC_CHECKOUT_RESUME_SECRET", "test-secret-value");
    const now = Date.parse("2026-12-14T12:00:00Z");
    const token = signResumeToken("Ada@Example.TEST", now);
    expect(token).toBeTruthy();
    expect(readResumeToken(token, now)).toBe("ada@example.test");
    expect(readResumeToken(token, now + 8 * 24 * 60 * 60 * 1000)).toBeNull();
    const [body, sig] = token!.split(".");
    expect(readResumeToken(`${body}.${sig}x`, now)).toBeNull();
    expect(readResumeToken("not-a-token", now)).toBeNull();
    expect(signResumeToken("not an email", now)).toBeNull();
  });

  it("stops after the limit inside one window and allows a later window", () => {
    const key = "resume-rate-ada@example.test";
    const start = 1_700_000_000_000;
    for (let i = 0; i < 8; i += 1) {
      expect(resumeRateAllows(key, start + i, 8, 60_000)).toBe(true);
    }
    expect(resumeRateAllows(key, start + 9, 8, 60_000)).toBe(false);
    expect(resumeRateAllows(key, start + 61_000, 8, 60_000)).toBe(true);
  });
});
