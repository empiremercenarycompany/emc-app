import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";

const HELP = SATURDAY_TABLE_COPY.askStaffEmail;

/** Same wording whether or not that email has a checkout, so the form does not reveal who enlisted. */
export function lostLinkNote(sent: boolean): string {
  if (sent) {
    return `If a checkout is open for that email, a new link is on its way. The link does not include your email address. If nothing arrives, write to ${HELP}.`;
  }
  return `We could not email a link just now. Write to ${HELP} and we will help you pay.`;
}
