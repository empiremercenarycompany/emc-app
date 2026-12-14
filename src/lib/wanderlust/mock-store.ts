import { cookies } from "next/headers";
import { parseMockState, type MockState } from "@/lib/wanderlust/fixtures";

export const MOCK_COOKIE = "wl_mock";
export const SAMPLE_COOKIE = "wl_sample";

export function mockCookieOptions(): {
  httpOnly: true;
  sameSite: "lax";
  path: string;
  maxAge: number;
  secure: boolean;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
    secure: process.env.NODE_ENV === "production",
  };
}

export async function readMockState(): Promise<MockState> {
  const jar = await cookies();
  return parseMockState(jar.get(MOCK_COOKIE)?.value);
}

export async function writeMockState(state: MockState): Promise<boolean> {
  const raw = JSON.stringify(state);
  if (raw.length > 3500) return false;
  const jar = await cookies();
  jar.set(MOCK_COOKIE, raw, mockCookieOptions());
  return true;
}

export async function readSamplePlayer(): Promise<boolean> {
  const jar = await cookies();
  return jar.get(SAMPLE_COOKIE)?.value === "1";
}

export async function writeSamplePlayer(): Promise<void> {
  const jar = await cookies();
  jar.set(SAMPLE_COOKIE, "1", mockCookieOptions());
}
