"use client";

import { useActionState, useState } from "react";
import { ConfirmAction } from "@/components/confirm-action";
import { Panel } from "@/components/ui";
import { assignCharacter, issueClaim, previewAssign, revokeClaim } from "@/lib/actions/character-claims";
import {
  assignConfirmCopy,
  displayClaimCode,
  GIVE_CODE,
  NO_SIGNED_IN_PLAYER,
  replaceAssignWarning,
  type AssignLook,
  type ClaimableRow,
} from "@/lib/rules/character-claims";

export function OfficerSheets({ rows }: { rows: ClaimableRow[] }) {
  if (rows.length === 0) {
    return <p>No officer sheets are waiting for a player.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {rows.map((row) => (
        <OfficerCard key={row.characterId} row={row} />
      ))}
    </div>
  );
}

function OfficerCard({ row }: { row: ClaimableRow }) {
  const [issued, issueAction, issuing] = useActionState(
    async (_previous: { error: string } | { code: string } | null, formData: FormData) => issueClaim(formData),
    null,
  );
  const shown = issued && "code" in issued ? displayClaimCode(issued.code) : "";

  return (
    <div data-character={row.characterName}>
      <Panel title={row.characterName}>
        <p>{row.squadName ?? "No squad"}</p>
        <p>{row.codeLabel}</p>
        <form action={issueAction}>
          <input type="hidden" name="character_id" value={row.characterId} />
          <button type="submit" disabled={issuing}>
            {issuing ? "Issuing" : row.hasOpenCode ? "Issue new code" : "Issue code"}
          </button>
        </form>
        {shown ? <IssuedCode code={shown} /> : null}
        {issued && "error" in issued ? <p role="alert">{issued.error}</p> : null}
        {row.hasOpenCode ? (
          <ConfirmAction
            action={revokeClaim}
            arm="Cancel code"
            confirm="Cancel this code"
            hidden={{ character_id: row.characterId }}
            done="Code cancelled."
          />
        ) : null}
        <AssignByEmail characterId={row.characterId} />
      </Panel>
    </div>
  );
}

function IssuedCode({ code }: { code: string }) {
  const [copyState, setCopyState] = useState<"idle" | "done" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("done");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <div>
      <p className="text-4xl select-all" data-testid="claim-code" aria-live="polite">
        {code}
      </p>
      <p>{GIVE_CODE}</p>
      <button className="secondary" type="button" onClick={() => void copy()}>
        Copy code
      </button>
      {copyState === "done" ? <p>Copied.</p> : null}
      {copyState === "failed" ? <p>Select the code and copy it.</p> : null}
    </div>
  );
}

function AssignByEmail({ characterId }: { characterId: string }) {
  const [generation, setGeneration] = useState(0);
  return <AssignForm key={generation} characterId={characterId} onBack={() => setGeneration((value) => value + 1)} />;
}

function AssignForm({ characterId, onBack }: { characterId: string; onBack: () => void }) {
  const [look, lookAction, looking] = useActionState(
    async (_previous: { error: string } | AssignLook | null, formData: FormData) => previewAssign(formData),
    null,
  );
  const [assigned, assignAction, assigning] = useActionState(
    async (_previous: { error: string } | { ok: true } | AssignLook | null, formData: FormData) =>
      assignCharacter(formData),
    null,
  );
  const pendingReplace = assigned && "kind" in assigned && assigned.kind === "replace" ? assigned : null;
  const looked = look && "kind" in look ? look : null;
  const confirm = pendingReplace ?? (looked && looked.kind !== "missing" ? looked : null);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-lg">Assign by email</h3>
      {assigned && "ok" in assigned ? (
        <p>Assigned.</p>
      ) : confirm ? (
        <AssignConfirm look={confirm} assigning={assigning} action={assignAction} onBack={onBack} />
      ) : (
        <form action={lookAction} className="flex flex-col gap-2">
          <input type="hidden" name="character_id" value={characterId} />
          <label>
            Player email
            <input name="email" type="email" autoComplete="off" required />
          </label>
          <button type="submit" disabled={looking}>
            {looking ? "Looking up" : "Look up"}
          </button>
        </form>
      )}
      {look && "error" in look ? <p role="alert">{look.error}</p> : null}
      {looked?.kind === "missing" ? <p role="alert">{NO_SIGNED_IN_PLAYER}</p> : null}
      {assigned && "error" in assigned ? <p role="alert">{assigned.error}</p> : null}
    </div>
  );
}

function AssignConfirm({
  look,
  assigning,
  action,
  onBack,
}: {
  look: Exclude<AssignLook, { kind: "missing" }>;
  assigning: boolean;
  action: (formData: FormData) => void;
  onBack: () => void;
}) {
  const overwrite = look.kind === "replace";
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="character_id" value={look.characterId} />
      <input type="hidden" name="profile_id" value={look.profileId} />
      <input type="hidden" name="display_name" value={look.displayName} />
      <input type="hidden" name="overwrite" value={overwrite ? "true" : "false"} />
      <p>{assignConfirmCopy(look.displayName)}</p>
      {overwrite ? <p>{replaceAssignWarning(look.currentCharacterName)}</p> : null}
      <button type="submit" disabled={assigning}>
        {assigning ? "Assigning" : overwrite ? "Replace and assign" : "Assign"}
      </button>
      <button className="secondary" type="button" onClick={onBack}>
        Back
      </button>
    </form>
  );
}
