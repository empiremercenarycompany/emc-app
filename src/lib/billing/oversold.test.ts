import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { paidSeatFromEvent } from "./oversold";

function completed(session: Partial<Stripe.Checkout.Session>): Stripe.Event {
  return {
    type: "checkout.session.completed",
    data: {
      object: {
        payment_status: "paid",
        status: "complete",
        ...session,
      },
    },
  } as Stripe.Event;
}

describe("paid seat from a checkout event", () => {
  it("reads the paid slot and a normalized email", () => {
    expect(
      paidSeatFromEvent(
        completed({
          metadata: { preferred_slot: "morning:2027-01-02", signup_email: "Ada@Example.TEST" },
        }),
      ),
    ).toEqual({ email: "ada@example.test", slot: "morning:2027-01-02" });
    expect(
      paidSeatFromEvent(
        completed({
          metadata: {
            preferred_slot: "morning:2027-01-02",
            preferred_slot_2: "Daytime:2027-01-09",
            checkout_slot: "second",
          },
          customer_details: { email: "Second@Example.TEST" } as Stripe.Checkout.Session["customer_details"],
        }),
      ),
    ).toEqual({ email: "second@example.test", slot: "afternoon:2027-01-09" });
  });

  it("ignores an unpaid session, a missing slot, and any other event", () => {
    expect(
      paidSeatFromEvent(
        completed({
          payment_status: "unpaid",
          status: "open",
          metadata: { preferred_slot: "morning:2027-01-02", signup_email: "a@example.test" },
        }),
      ),
    ).toBeNull();
    expect(
      paidSeatFromEvent(
        completed({
          metadata: { signup_email: "a@example.test" },
        }),
      ),
    ).toBeNull();
    expect(paidSeatFromEvent({ type: "customer.created", data: { object: {} } } as Stripe.Event)).toBeNull();
  });
});
