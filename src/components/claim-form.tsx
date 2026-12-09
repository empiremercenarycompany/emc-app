"use client";

import { useActionState, useState } from "react";
import { checkClaimCode, claimCharacter } from "@/lib/actions/character-claims";
import { claimReplaceCopy, claimTakeCopy, type ClaimUi } from "@/lib/rules/character-claims";

export function ClaimForm() {
  const [generation, setGeneration] = useState(0);
  return <ClaimSteps key={generation} onKeep={() => setGeneration((value) => value + 1)} />;
}

function ClaimSteps({ onKeep }: { onKeep: () => void }) {
  const [checked, checkAction, checking] = useActionState(
    async (_previous: { error: string } | ClaimUi | null, formData: FormData) => checkClaimCode(formData),
    null,
  );
  const [claimed, claimAction, claiming] = useActionState(
    async (_previous: { error: string } | ClaimUi | null, formData: FormData) => claimCharacter(formData),
    null,
  );
  const preview = claimed && "kind" in claimed ? claimed : checked && "kind" in checked ? checked : null;

  return (
    <div className="flex flex-col gap-3">
      <form action={checkAction} className="flex flex-col gap-2">
        <label>
          Code
          <input name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} />
        </label>
        <button type="submit" disabled={checking}>
          {checking ? "Checking" : "Check code"}
        </button>
      </form>
      {checked && "error" in checked ? <p role="alert">{checked.error}</p> : null}
      {preview?.kind === "bad" ? <p role="alert">{preview.message}</p> : null}
      {preview?.kind === "take" ? (
        <form action={claimAction} className="flex flex-col gap-2">
          <p>{claimTakeCopy(preview.characterName)}</p>
          <input type="hidden" name="code" value={preview.code} />
          <input type="hidden" name="overwrite" value="false" />
          <button type="submit" disabled={claiming}>
            {claiming ? "Taking the character" : "Take this character"}
          </button>
        </form>
      ) : null}
      {preview?.kind === "replace" ? (
        <form action={claimAction} className="flex flex-col gap-2">
          <p>{claimReplaceCopy(preview.characterName, preview.currentCharacterName)}</p>
          <input type="hidden" name="code" value={preview.code} />
          <input type="hidden" name="overwrite" value="true" />
          <button type="submit" disabled={claiming}>
            {claiming ? "Replacing" : "Replace my character"}
          </button>
          <button className="secondary" type="button" onClick={onKeep}>
            Keep my character
          </button>
        </form>
      ) : null}
      {claimed && "error" in claimed ? <p role="alert">{claimed.error}</p> : null}
    </div>
  );
}
