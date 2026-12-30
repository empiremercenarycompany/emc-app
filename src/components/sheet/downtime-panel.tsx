"use client";

import {
  openDowntimeGoal,
  resolveDowntimeRequest,
  submitDowntimeRequest,
  withdrawDowntimeRequest,
} from "@/lib/actions/inventory";
import { downtimeAvailable, downtimeDc } from "@/lib/rules/downtime";
import type { SheetInventory } from "@/lib/inventory-load";

export function DowntimePanel({
  characterId,
  inventory,
  readOnly,
  staff,
}: {
  characterId: string | null;
  inventory: SheetInventory;
  readOnly: boolean;
  staff: boolean;
}) {
  const available = downtimeAvailable(inventory.downtime, inventory.downtimeReserved);
  const canResolve = staff || inventory.settings.downtimeResolver === "player";
  return (
    <div className="flex flex-col gap-3 sheet-doc">
      <article className="paper">
        <h3 className="sheet-abilities-title">Downtime</h3>
        <p>
          Available {available}
          {inventory.downtimeReserved > 0 ? ` · ${inventory.downtimeReserved} staked` : ""}
        </p>
        <p className="sheet-note">
          Downtime is separate from Growth. Each attended session can add {inventory.settings.downtimePerSession}. A stake of 1
          needs 20 on a plain d20. Each extra stake lowers that by 5. A stake of 5 succeeds. A failed roll loses only the stake.
        </p>
      </article>
      <article className="paper">
        <h3 className="sheet-abilities-title">Goals</h3>
        {inventory.goals.length === 0 ? <p className="text-mute">No downtime goals yet.</p> : null}
        <ul className="feature-list">
          {inventory.goals.map((goal) => (
            <li key={goal.id}>
              {goal.title} · {goal.successes}/{goal.required}
              {goal.status === "complete" ? " · complete" : ""}
            </li>
          ))}
        </ul>
        {characterId && !readOnly ? (
          <form
            action={async (formData) => {
              await openDowntimeGoal(formData);
            }}
          >
            <input type="hidden" name="character_id" value={characterId} />
            <label>
              Goal
              <select name="tier_id" required defaultValue={inventory.tiers[0]?.id}>
                {inventory.tiers.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name} · {tier.successesRequired} successes
                  </option>
                ))}
              </select>
            </label>
            <label>
              Name
              <input name="title" required placeholder="What you are training" />
            </label>
            <button type="submit" className="secondary">
              Open goal
            </button>
          </form>
        ) : null}
      </article>
      {characterId && !readOnly ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Stake</h3>
          <form
            action={async (formData) => {
              await submitDowntimeRequest(formData);
            }}
          >
            <label>
              Goal
              <select name="goal_id" required defaultValue="">
                <option value="" disabled>
                  Choose a goal
                </option>
                {inventory.goals
                  .filter((goal) => goal.status === "open")
                  .map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {goal.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Stake
              <select name="stake" defaultValue="1">
                {[1, 2, 3, 4, 5].map((stake) => (
                  <option key={stake} value={stake}>
                    {stake}
                    {downtimeDc(stake) ? ` · DC ${downtimeDc(stake)}` : " · automatic"}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="secondary">
              Submit stake
            </button>
          </form>
        </article>
      ) : null}
      <article className="paper">
        <h3 className="sheet-abilities-title">History</h3>
        {inventory.downtimeRequests.length === 0 ? <p className="text-mute">No downtime submissions yet.</p> : null}
        <ul className="feature-list">
          {inventory.downtimeRequests.map((row) => (
            <li key={row.id}>
              Stake {row.stake} · {row.status}
              {row.roll != null ? ` · d20 ${row.roll}` : ""}
              {row.succeeded == null ? "" : row.succeeded ? " · success" : " · failure"}
              {row.status === "pending" && characterId && !readOnly ? (
                <button type="button" className="secondary" onClick={() => void withdrawDowntimeRequest(row.id)}>
                  Withdraw
                </button>
              ) : null}
              {row.status === "pending" && canResolve && characterId ? (
                <form
                  action={async (formData) => {
                    await resolveDowntimeRequest(formData);
                  }}
                >
                  <input type="hidden" name="request_id" value={row.id} />
                  <label>
                    d20
                    <input name="roll" inputMode="numeric" defaultValue={row.stake === 5 ? "20" : ""} />
                  </label>
                  <button type="submit" className="secondary">
                    Record result
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </article>
    </div>
  );
}
