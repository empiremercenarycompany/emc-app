type AuthError = { message?: string } | null;

export type EmailSignInClient = {
  verify: () => Promise<{ error: AuthError }>;
  getUser: () => Promise<{ user: unknown }>;
};

/**
 * Finish an email sign-in. The token is spent by verify().
 * A second request with the same token fails, but a session from the first
 * request still counts as signed in.
 */
export async function completeEmailSignIn(client: EmailSignInClient): Promise<boolean> {
  const verified = await client.verify();
  if (!verified.error) return true;
  const session = await client.getUser();
  return Boolean(session.user);
}

export async function sessionIsOpen(client: Pick<EmailSignInClient, "getUser">): Promise<boolean> {
  const session = await client.getUser();
  return Boolean(session.user);
}
