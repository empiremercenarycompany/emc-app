"use client";

import { useState } from "react";
import { Page } from "@/components/ui";

export function MusterPreview() {
  const [sealed, setSealed] = useState(false);
  return (
    <Page title="Table Muster">
      <div data-testid="roster-empty" aria-disabled="true" className="text-mute">
        <p>Empty Player</p>
        <p>Nothing waiting</p>
      </div>
      <button type="button" onClick={() => setSealed(true)}>
        Seal all (4)
      </button>
      {sealed ? <p role="status">Sealed 4</p> : null}
    </Page>
  );
}
