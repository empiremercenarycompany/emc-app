import { describe, expect, it } from "vitest";
import { completeEmailSignIn } from "./auth-finish";

function memoryClient() {
  let tokenUsed = false;
  let user: { id: string } | null = null;
  let verifyCalls = 0;
  return {
    verifyCalls: () => verifyCalls,
    async verify() {
      verifyCalls += 1;
      if (tokenUsed) return { error: { message: "One-time token not found" } };
      tokenUsed = true;
      user = { id: "player-fixture" };
      return { error: null };
    },
    async getUser() {
      return { user };
    },
    signInWithoutVerify() {
      user = { id: "player-fixture" };
    },
  };
}

describe("email sign-in completion", () => {
  it("treats a second request as signed in after the first verify used the token", async () => {
    const client = memoryClient();
    expect(await completeEmailSignIn(client)).toBe(true);
    expect(await completeEmailSignIn(client)).toBe(true);
    expect(client.verifyCalls()).toBe(2);
  });

  it("keeps an existing session when verify fails", async () => {
    const client = memoryClient();
    client.signInWithoutVerify();
    expect(await completeEmailSignIn(client)).toBe(true);
  });

  it("fails when verify fails and no session exists", async () => {
    const client = {
      async verify() {
        return { error: { message: "One-time token not found" } };
      },
      async getUser() {
        return { user: null };
      },
    };
    expect(await completeEmailSignIn(client)).toBe(false);
  });
});
