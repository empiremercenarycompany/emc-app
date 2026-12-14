import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { readMyRole, readOwnClaimIds, readPublicSchedule, readSignedInUserId, readStaffSchedule, isDraftStaff } from "@/lib/wanderlust/db";
import { materializeTables, type MockState } from "@/lib/wanderlust/fixtures";
import { wanderlustFixtureWritesAllowed, wanderlustUseDatabase } from "@/lib/wanderlust/flag";
import { readMockState, readSamplePlayer } from "@/lib/wanderlust/mock-store";
import type { WanderlustTable } from "@/lib/wanderlust/model";

export type Board = {
  source: "fixture" | "database";
  notice: string | null;
  tables: WanderlustTable[];
  viewerKey: string | null;
  writes: boolean;
  sampleAllowed: boolean;
  /** Null on the sample board, where Company roles are not consulted. */
  staff: boolean | null;
};

async function viewerKey(): Promise<string | null> {
  const signedIn = await readSignedInUserId();
  if (signedIn) return signedIn;
  if (!wanderlustFixtureWritesAllowed()) return null;
  return (await readSamplePlayer()) ? "sample" : null;
}

function fixtureBoard(state: MockState, key: string | null, notice: string): Board {
  return {
    source: "fixture",
    notice,
    tables: materializeTables(state),
    viewerKey: key,
    writes: wanderlustFixtureWritesAllowed() && key !== null,
    sampleAllowed: wanderlustFixtureWritesAllowed() && key === null,
    staff: null,
  };
}

export async function loadBoard(): Promise<Board> {
  const key = await viewerKey();
  const signedIn = key && key !== "sample" ? key : null;
  if (wanderlustUseDatabase()) {
    const own = signedIn ? ((await readOwnClaimIds(signedIn)) ?? new Set<string>()) : new Set<string>();
    const tables = await readPublicSchedule(signedIn, own);
    if (tables) {
      return {
        source: "database",
        notice: null,
        tables,
        viewerKey: signedIn,
        writes: Boolean(signedIn),
        sampleAllowed: false,
        staff: null,
      };
    }
  }
  const notice = wanderlustUseDatabase() ? WANDERLUST_COPY.dbNotApplied : WANDERLUST_COPY.sampleList;
  return fixtureBoard(await readMockState(), wanderlustUseDatabase() ? signedIn : key, notice);
}

export async function loadStaffBoard(): Promise<Board> {
  const key = await viewerKey();
  const signedIn = key && key !== "sample" ? key : null;
  if (wanderlustUseDatabase()) {
    if (!signedIn) {
      const board = await loadBoard();
      return { ...board, staff: false, writes: false, sampleAllowed: false };
    }
    const role = await readMyRole();
    if (!isDraftStaff(role)) {
      const board = await loadBoard();
      return {
        ...board,
        staff: false,
        writes: false,
        notice: board.source === "database" ? WANDERLUST_COPY.dmRoleRequired : board.notice,
      };
    }
    const own = (await readOwnClaimIds(signedIn)) ?? new Set<string>();
    const staff = await readStaffSchedule(signedIn, own);
    if (staff.ok) {
      return {
        source: "database",
        notice: null,
        tables: staff.tables,
        viewerKey: signedIn,
        writes: true,
        sampleAllowed: false,
        staff: true,
      };
    }
    const board = await loadBoard();
    return { ...board, staff: false, writes: false, notice: staff.message };
  }
  const board = fixtureBoard(await readMockState(), key, WANDERLUST_COPY.dmRoleNote);
  return {
    ...board,
    writes: wanderlustFixtureWritesAllowed(),
    sampleAllowed: false,
    staff: null,
  };
}
