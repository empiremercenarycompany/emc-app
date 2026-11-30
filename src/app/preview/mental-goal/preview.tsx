"use client";

import { MentalGoalForm } from "@/components/mental-goal-form";

/** Local check of the mental goal sheet. Nothing here is saved. */
export function MentalGoalPreview() {
  return (
    <div className="sheet-backdrop">
      <div className="sheet-panel-pop" role="dialog" aria-modal="true" aria-label="Mental goal">
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <h2>Mental goal</h2>
          <button type="button" className="sheet-close" aria-label="Close">
            ×
          </button>
        </div>
        <MentalGoalForm required onSaved={() => undefined} existing={[]} />
      </div>
    </div>
  );
}
