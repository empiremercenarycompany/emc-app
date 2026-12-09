"use client";

import { useActionState } from "react";
import { sendLostCheckoutLink } from "@/lib/actions/checkout-link";
import type { ActionResult } from "@/lib/types";

export function LostCheckoutLink() {
  const [state, action, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => sendLostCheckoutLink(formData),
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <h2>Lost your link?</h2>
      <p>Enter the email you enlisted with. If checkout is still open, we send a new link.</p>
      <label>
        Email you enlisted with
        <input type="email" name="email" required autoComplete="email" maxLength={200} />
      </label>
      <button className="secondary" type="submit" disabled={pending}>
        {pending ? "Sending" : "Send my link"}
      </button>
      {state && "error" in state ? <p role="alert">{state.error}</p> : null}
      {state && "ok" in state && state.note ? <p>{state.note}</p> : null}
    </form>
  );
}
