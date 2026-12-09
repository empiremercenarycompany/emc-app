"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ResultForm } from "@/components/result-form";
import type { ActionResult } from "@/lib/types";

export function FinalizeAllForm({
  action,
  squads,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  squads: { id: string; name: string; count: number }[];
}) {
  const [squadId, setSquadId] = useState("");
  const [open, setOpen] = useState(false);
  const squad = squads.find((row) => row.id === squadId) ?? null;
  const count = squad?.count ?? 0;
  const name = squad?.name.trim() || "this squad";
  const summary = `This will finalize ${count} ${count === 1 ? "item" : "items"} for ${name}.`;

  return (
    <div className="flex flex-col gap-3">
      <label>
        Squad
        <select name="squad_id" required value={squadId} onChange={(event) => setSquadId(event.target.value)}>
          <option value="" disabled>
            Squad
          </option>
          {squads.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </select>
      </label>
      <button className="secondary" type="button" disabled={!squad} onClick={() => setOpen(true)}>
        Finalize all
      </button>
      {open && squad ? (
        <ConfirmDialog title="Finalize all" onCancel={() => setOpen(false)}>
          <p>{summary}</p>
          <ResultForm action={action} submit="Finalize these" secondary done="Finalized.">
            <input type="hidden" name="squad_id" value={squad.id} />
            <input type="hidden" name="confirm" value="yes" />
          </ResultForm>
          <button className="secondary" type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
