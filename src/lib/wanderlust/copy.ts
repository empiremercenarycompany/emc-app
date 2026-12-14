import type { ClaimDenial, NewTableFailure, TablePhase } from "@/lib/wanderlust/model";

/** Placeholder sentences for the Wanderlust draft. No live offer is stated here. */

export const WANDERLUST_COPY = {
  placeholder: "Placeholder. This is a draft and not a live sign-up.",
  product: "Wanderlust",
  scheduleTitle: "Schedule",
  scheduleLede: "Placeholder. Upcoming tables, with the date, the time, and how many seats are left.",
  sampleList: "Placeholder. These tables are sample data in the app. They are not saved in a database.",
  empty: "No upcoming tables.",
  age: "Ages 16 and up.",
  timeZone: "Times are shown in America/Denver. Placeholder.",
  viewTable: "View table",
  back: "Back to the schedule",
  scheduleLink: "Schedule",
  signupsLink: "Your seats",
  loreLink: "Lore",
  dmLink: "DM view",
  signupsTitle: "Your seats",
  signupsLede: "Placeholder. Tables where you have a seat.",
  signupsEmpty: "You have no seats yet.",
  signupsSignIn: "Sign in to see your seats.",
  loreTitle: "Lore",
  loreLede: "Placeholder. Player-visible pages, when a source is configured.",
  loreEmpty: "Placeholder. No lore source is configured.",
  loreUnreadable: "Placeholder. The lore source could not be read.",
  loreMissing: "That page is not listed.",
  loreBack: "Back to lore",
  loreSectionEmpty: "No pages in this section.",
  tableTitle: "Table",
  tableLede: "Placeholder. Claim one seat at this table.",
  seatsHeldNote: "Placeholder. Some seats in the sample are already held so the count is not the full table.",
  yourSeat: "You have a seat at this table.",
  claim: "Claim a seat",
  release: "Release this seat",
  signIn: "Sign in to claim a seat",
  sample: "Continue as a sample player",
  sampleNote: "Placeholder. This sample player exists only in this browser. It is not a real account.",
  ageCheck: "I am 16 or older",
  claimOk: "Placeholder. This seat is held for you in this browser.",
  releaseOk: "Placeholder. The seat is open again in this browser.",
  claimSaved: "Placeholder. The seat is saved.",
  releaseSaved: "Placeholder. The seat is open again.",
  full: "This table has no seats left.",
  already: "You already have a seat at this table.",
  missing: "That table is not listed.",
  closed: "That table is not open.",
  started: "That table has already started.",
  ageRequired: "Confirm you are 16 or older.",
  signInFirst: "Sign in to claim a seat.",
  notYours: "You do not have a seat at this table.",
  readOnly: "Placeholder. Claiming a seat needs the draft database, which is not applied.",
  unavailable: "This draft is turned off.",
  couldNot: "That could not be saved.",
  dbNotApplied: "Placeholder. The draft database is not applied, so this sample list is showing.",
  dmTitle: "DM view",
  dmLede: "Placeholder. A stub for a DM or an admin. It does not change the Company schedule.",
  dmRoleNote:
    "Placeholder. Role checks use a separate draft table once that schema is applied. This page does not read Company roles.",
  dmSignIn: "Sign in to use DM tools.",
  dmRoleRequired: "A DM or admin role on this draft is required.",
  dmReadOnly: "Placeholder. Adding or cancelling a table needs the draft database, which is not applied.",
  addTable: "Add a table",
  cancelTable: "Cancel table",
  added: "Placeholder. The table was added in this browser.",
  addedSaved: "Placeholder. The table was saved.",
  cancelledNote: "Placeholder. The table was cancelled in this browser.",
  cancelledSaved: "Placeholder. The table was cancelled.",
  titleLabel: "Title",
  dateLabel: "Date",
  startLabel: "Start",
  endLabel: "End",
  capacityLabel: "Seats",
  titleHint: "Placeholder title",
  badTitle: "Use a title of 80 characters or fewer.",
  badCapacity: "Use a seat count from 1 to 12.",
  badWhen: "Use a start time that is before the end time.",
  badFuture: "Use a start time that has not passed.",
  sampleFull: "This sample can hold 20 added tables.",
  phaseUpcoming: "Upcoming",
  phaseStarted: "Already started",
  phaseCancelled: "Cancelled",
  phaseFull: "No seats left",
} as const;

export function phaseLabel(phase: TablePhase): string {
  switch (phase) {
    case "upcoming":
      return WANDERLUST_COPY.phaseUpcoming;
    case "started":
      return WANDERLUST_COPY.phaseStarted;
    case "cancelled":
      return WANDERLUST_COPY.phaseCancelled;
    case "full":
      return WANDERLUST_COPY.phaseFull;
  }
}

export function newTableFailureCopy(reason: NewTableFailure): string {
  switch (reason) {
    case "title":
      return WANDERLUST_COPY.badTitle;
    case "capacity":
      return WANDERLUST_COPY.badCapacity;
    case "when":
      return WANDERLUST_COPY.badWhen;
    case "future":
      return WANDERLUST_COPY.badFuture;
  }
}

export function claimDenialCopy(reason: ClaimDenial): string {
  switch (reason) {
    case "missing":
      return WANDERLUST_COPY.missing;
    case "closed":
      return WANDERLUST_COPY.closed;
    case "started":
      return WANDERLUST_COPY.started;
    case "already":
      return WANDERLUST_COPY.already;
    case "age":
      return WANDERLUST_COPY.ageRequired;
    case "full":
      return WANDERLUST_COPY.full;
  }
}
