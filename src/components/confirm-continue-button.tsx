"use client";

import { useFormStatus } from "react-dom";

export function ConfirmContinueButton() {
  const { pending } = useFormStatus();
  return (
    <button className="primary" disabled={pending} type="submit">
      {pending ? "Signing in..." : "Continue"}
    </button>
  );
}
