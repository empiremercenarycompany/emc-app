/** Which home cards have something to read. Empty cards stay off the first screen. */
export function sirathHomeCards(input: {
  hasLastSession: boolean;
  sessionLinks: number;
  checkinLinks: number;
}): { recap: boolean; check: boolean } {
  return {
    recap: input.hasLastSession || input.sessionLinks > 0,
    check: input.checkinLinks > 0,
  };
}
