"use client";

import { useActionState, useState } from "react";
import { ImpactCard } from "@/components/ui";
import type { ActionResult } from "@/lib/types";

export function ResultForm({
  action,
  submit,
  children = null,
  secondary,
  primary,
  showSubmit = true,
  allowSubmit = true,
  submitDisabled = false,
  done,
  celebrate = false,
  confirmStep = false,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  submit: string;
  children?: React.ReactNode;
  secondary?: boolean;
  primary?: boolean;
  showSubmit?: boolean;
  allowSubmit?: boolean;
  submitDisabled?: boolean;
  done?: string;
  celebrate?: boolean;
  /** First press arms the form. The second press sends confirm=yes. */
  confirmStep?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => action(formData),
    null,
  );

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        if (!allowSubmit) event.preventDefault();
        if (confirmStep && !armed) {
          event.preventDefault();
          setArmed(true);
        }
      }}
    >
      {children}
      {confirmStep && armed ? <input type="hidden" name="confirm" value="yes" /> : null}
      {confirmStep && armed ? (
        <p className="text-sm text-mute">This step is the confirm. It does not run until you press the button.</p>
      ) : null}
      {showSubmit ? (
        <button
          className={secondary ? "secondary" : primary ? "primary" : undefined}
          disabled={pending || submitDisabled}
          type="submit"
          aria-busy={pending}
        >
          {pending ? "Saving" : confirmStep && armed ? `Confirm: ${submit}` : submit}
        </button>
      ) : null}
      {confirmStep && armed ? (
        <button className="secondary" type="button" onClick={() => setArmed(false)}>
          Cancel
        </button>
      ) : null}
      {state && "error" in state ? <p role="alert">{state.error}</p> : null}
      {state && "ok" in state ? (
        <p className={celebrate ? "reward-ready" : undefined} role="status">
          {state.note ?? done ?? "Saved."}
        </p>
      ) : null}
      {state && "impact" in state ? <ImpactCard impact={state.impact} /> : null}
    </form>
  );
}
