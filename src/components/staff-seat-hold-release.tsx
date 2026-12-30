"use client";

import { useActionState } from "react";
import { releaseStaffSiteSeatHold } from "@/lib/actions/site-seat-holds";
import type { ActionResult } from "@/lib/types";

export function StaffSeatHoldRelease({ holdId }: { holdId: string }) {
  const [state, action] = useActionState(
    async (_prev: ActionResult | null, formData: FormData) => releaseStaffSiteSeatHold(formData),
    null,
  );
  return (
    <form action={action}>
      <input type="hidden" name="hold_id" value={holdId} />
      <button className="secondary" type="submit">
        Release hold
      </button>
      {state && "error" in state ? <p>{state.error}</p> : null}
    </form>
  );
}
