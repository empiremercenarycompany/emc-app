"use client";

import { useEffect, useState } from "react";
import {
  openDowntimeGoal,
  resolveDowntimeRequest,
  submitDowntimeRequest,
  withdrawDowntimeRequest,
} from "@/lib/actions/inventory";
import {
  downtimeBalanceLabel,
  downtimeConfirmSpend,
  downtimeEmptyBalance,
  downtimeFinished,
  downtimeMiss,
  downtimeMoreForGuarantee,
  downtimeNothingChosen,
  downtimeOneAway,
  downtimeProgress,
  downtimeRulesCopy,
  downtimeSuccess,
  downtimeWaitingForDm,
  downtimeWeekCapReached,
} from "@/content/downtime";
import { downtimeAvailable, downtimeChance, downtimeNeedLine } from "@/lib/rules/downtime";
import type { SheetInventory } from "@/lib/inventory-load";

const HOW_KEY = "emc-downtime-how-seen";

export function DowntimePanel({
  characterId,
  characterName,
  inventory,
  readOnly,
  staff,
}: {
  characterId: string | null;
  characterName: string;
  inventory: SheetInventory;
  readOnly: boolean;
  staff: boolean;
}) {
  const available = downtimeAvailable(inventory.downtime, inventory.downtimeReserved);
  const canResolve = staff || inventory.settings.downtimeResolver === "player";
  const dmRecords = inventory.settings.downtimeResolver !== "player";
  const copy = downtimeRulesCopy({
    perSession: inventory.settings.downtimePerSession,
    perLog: inventory.settings.downtimePerLog,
    logWeekCap: inventory.settings.downtimeLogWeekCap,
    minTry: inventory.settings.downtimeMinTry,
  });
  const openTraining = inventory.goals.filter((goal) => goal.status === "open");
  const [howOpen, setHowOpen] = useState(true);
  const [trainingId, setTrainingId] = useState(openTraining[0]?.id ?? "");
  const [spend, setSpend] = useState<number | "">(available >= 5 ? 5 : "");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tryAnyway, setTryAnyway] = useState(false);
  const chosen = openTraining.find((goal) => goal.id === trainingId) ?? null;
  const spendNumber = typeof spend === "number" ? spend : 0;
  const missingForFive = Math.max(0, 5 - available);

  useEffect(() => {
    setHowOpen(window.localStorage.getItem(HOW_KEY) !== "1");
  }, []);

  async function sendSpend() {
    if (!chosen || spendNumber < 1 || busy) return;
    setBusy(true);
    const form = new FormData();
    form.set("goal_id", chosen.id);
    form.set("stake", String(spendNumber));
    await submitDowntimeRequest(form);
    setBusy(false);
    setConfirming(false);
  }

  return (
    <div className="flex flex-col gap-3 sheet-doc downtime-panel">
      <article className="paper">
        <h3 className="sheet-abilities-title">{copy.title}</h3>
        <p>{available > 0 || inventory.downtimeReserved > 0 ? downtimeBalanceLabel(available) : downtimeEmptyBalance()}</p>
        {inventory.downtimeReserved > 0 ? (
          <p className="sheet-note">
            {inventory.downtimeReserved} downtime point{inventory.downtimeReserved === 1 ? " is" : "s are"} in a try waiting on a result.
          </p>
        ) : null}
        <p className="sheet-note">
          {Math.min(available, 5)} of 5 downtime points saved toward a guaranteed success.
        </p>
        <p className="sheet-note">{copy.intro}</p>
        {inventory.goalAwardsThisWeek >= inventory.settings.downtimeLogWeekCap ? (
          <p className="sheet-note">{downtimeWeekCapReached(inventory.settings.downtimeLogWeekCap)}</p>
        ) : null}
      </article>

      <article className="paper">
        <h3 className="sheet-abilities-title">Current training</h3>
        {inventory.goals.length === 0 ? <p>{downtimeNothingChosen()}</p> : null}
        <ul className="feature-list">
          {inventory.goals.map((goal) => (
            <li key={goal.id}>
              <p>
                {goal.title} · {downtimeProgress(goal.successes, goal.required)}
              </p>
              <p className="downtime-pips" aria-hidden="true">
                {Array.from({ length: goal.required }, (_, index) => (
                  <span key={index} className={index < goal.successes ? "pip is-on" : "pip"} />
                ))}
              </p>
              {goal.status === "open" && goal.required - goal.successes === 1 ? <p>{downtimeOneAway(goal.title)}</p> : null}
              {goal.status === "complete" ? <p>{downtimeFinished(characterName, goal.title)}</p> : null}
            </li>
          ))}
        </ul>
        {available > 0 && available < 4 ? <p>{downtimeMoreForGuarantee(missingForFive)}</p> : null}
        {characterId && !readOnly && openTraining.length > 0 ? (
          <div className="downtime-spend">
            {available < inventory.settings.downtimeMinTry ? (
              <p className="sheet-note">A try needs at least {inventory.settings.downtimeMinTry} downtime points.</p>
            ) : available < 4 && !tryAnyway ? (
              <button type="button" className="secondary" onClick={() => setTryAnyway(true)}>
                Try now anyway
              </button>
            ) : (
              <>
                <label>
                  Training
                  <select value={trainingId} onChange={(event) => setTrainingId(event.target.value)}>
                    {openTraining.map((goal) => (
                      <option key={goal.id} value={goal.id}>
                        {goal.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Downtime points to spend
                  <select
                    value={spend}
                    onChange={(event) => {
                      setSpend(event.target.value ? Number(event.target.value) : "");
                      setConfirming(false);
                    }}
                  >
                    <option value="">Choose</option>
                    {[1, 2, 3, 4, 5]
                      .filter((count) => count >= inventory.settings.downtimeMinTry && count <= available)
                      .map((count) => (
                        <option key={count} value={count}>
                          {count} · {downtimeNeedLine(count)} · {count === 5 ? "Guaranteed" : `${downtimeChance(count)}%`}
                        </option>
                      ))}
                  </select>
                </label>
                {confirming && spendNumber > 0 ? (
                  <div>
                    <p>{downtimeConfirmSpend(spendNumber)}</p>
                    {spendNumber < 5 && chosen ? (
                      <p className="sheet-note">If you miss, you keep your {chosen.successes} successes.</p>
                    ) : null}
                    <button type="button" className="primary" disabled={busy} onClick={() => void sendSpend()}>
                      {busy ? "Sending" : "Confirm"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    disabled={spendNumber < 1 || !chosen}
                    onClick={() => setConfirming(true)}
                  >
                    Spend downtime points
                  </button>
                )}
              </>
            )}
          </div>
        ) : null}
        {characterId && !readOnly ? (
          <form
            action={async (formData) => {
              await openDowntimeGoal(formData);
            }}
          >
            <input type="hidden" name="character_id" value={characterId} />
            <label>
              Training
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
              <input name="title" required placeholder="What you are learning" />
            </label>
            <button type="submit" className="secondary">
              Start training
            </button>
          </form>
        ) : null}
      </article>

      <details
        className="paper"
        open={howOpen}
        onToggle={(event) => {
          const open = event.currentTarget.open;
          setHowOpen(open);
          if (!open) window.localStorage.setItem(HOW_KEY, "1");
        }}
      >
        <summary>{copy.howTitle}</summary>
        <ol>
          {copy.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        <h4>{copy.earnTitle}</h4>
        <ul>
          {copy.earn.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p>{copy.separate}</p>
        {dmRecords ? <p className="sheet-note">{copy.dmNote}</p> : null}
      </details>

      <article className="paper">
        <h3 className="sheet-abilities-title">{copy.learnTitle}</h3>
        <ul className="feature-list">
          {copy.learn.map((row) => (
            <li key={row.name}>
              <strong>{row.name}</strong> · {row.successes} successes
              <p className="sheet-note">{row.meaning}</p>
            </li>
          ))}
        </ul>
      </article>

      <details className="paper">
        <summary>{copy.spendTitle}</summary>
        <p>{copy.spendIntro}</p>
        <table className="downtime-table">
          <thead>
            <tr>
              <th>Downtime points spent</th>
              <th>You need to roll</th>
              <th>Your chance</th>
            </tr>
          </thead>
          <tbody>
            {copy.spendRows.map((row) => (
              <tr key={row.spend}>
                <td>{row.spend}</td>
                <td>{row.need}</td>
                <td>{row.chance}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul>
          {copy.spendNotes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <h4>{copy.beforeTitle}</h4>
        <p>{copy.before}</p>
        <p>{copy.guaranteedTitle}</p>
        <ul>
          {copy.guaranteed.map((row) => (
            <li key={row.name}>
              {row.name}: {row.total} downtime points
            </li>
          ))}
        </ul>
        <p>{copy.example}</p>
      </details>

      <details className="paper">
        <summary>History</summary>
        {inventory.downtimeRequests.length === 0 ? <p className="text-mute">No tries yet.</p> : null}
        <ul className="feature-list">
          {inventory.downtimeRequests.map((row) => {
            const training = inventory.goals.find((goal) => goal.id === row.goalId);
            return (
              <li key={row.id}>
                {row.status === "pending" ? downtimeWaitingForDm() : null}
                {row.status === "resolved" && row.succeeded ? downtimeSuccess(training?.successes ?? 0, training?.required ?? 0) : null}
                {row.status === "resolved" && row.succeeded === false ? downtimeMiss(row.stake, training?.successes ?? 0) : null}
                {row.status === "withdrawn" ? "This try was withdrawn." : null}
                {row.roll != null ? ` Roll ${row.roll}.` : ""}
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
            );
          })}
        </ul>
      </details>
    </div>
  );
}
