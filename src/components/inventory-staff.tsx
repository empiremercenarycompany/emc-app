import { ResultForm } from "@/components/result-form";
import {
  staffCompleteDowntimeGoal,
  staffGrantDowntime,
  staffGrantItem,
  staffRecordCoins,
  staffResolveInventoryRequest,
  staffSaveInventorySettings,
} from "@/lib/actions/inventory";
import type { InventorySettings } from "@/lib/rules/inventory";

export function InventoryStaff({
  settings,
  characters,
  catalog,
  requests,
  goals,
}: {
  settings: InventorySettings;
  characters: { id: string; name: string }[];
  catalog: { id: string; name: string }[];
  requests: { id: string; characterName: string; kind: string }[];
  goals: { id: string; characterName: string; title: string; successes: number; required: number }[];
}) {
  return (
    <section className="paper">
      <h2>Inventory and downtime</h2>
      <p className="sheet-note">Staff grants are logged. Players do not write these rows themselves unless a switch below allows it.</p>
      <ResultForm action={staffSaveInventorySettings} submit="Save switches">
        <label className="check-row">
          <input type="checkbox" name="player_coin_edits" defaultChecked={settings.playerCoinEdits} />
          Players may edit their own coins
        </label>
        <label className="check-row">
          <input type="checkbox" name="player_item_adds" defaultChecked={settings.playerItemAdds} />
          Players may add mundane catalog items
        </label>
        <label className="check-row">
          <input type="checkbox" name="player_holdings_visible" defaultChecked={settings.playerHoldingsVisible} />
          Players may see squad and Company holdings
        </label>
        <label className="check-row">
          <input type="checkbox" name="player_split_visible" defaultChecked={settings.playerSplitVisible} />
          Players may see the purse split
        </label>
        <label>
          Personal share
          <input name="split_personal" inputMode="numeric" defaultValue={settings.splitPersonal} />
        </label>
        <label>
          Squad share
          <input name="split_squad" inputMode="numeric" defaultValue={settings.splitSquad} />
        </label>
        <label>
          Company share
          <input name="split_company" inputMode="numeric" defaultValue={settings.splitCompany} />
        </label>
        <label>
          Downtime per attended session
          <input name="downtime_per_session" inputMode="numeric" defaultValue={settings.downtimePerSession} />
        </label>
        <label>
          Downtime per mental or social goal log
          <input name="downtime_per_log" inputMode="numeric" defaultValue={settings.downtimePerLog} />
        </label>
        <label>
          Weekly cap on downtime from goal logs
          <input name="downtime_log_week_cap" inputMode="numeric" defaultValue={settings.downtimeLogWeekCap} />
        </label>
        <label>
          Downtime points needed before a try opens
          <input name="downtime_min_try" inputMode="numeric" defaultValue={settings.downtimeMinTry} />
        </label>
        <label>
          Who records a downtime result
          <select name="downtime_resolver" defaultValue={settings.downtimeResolver}>
            <option value="staff">Staff</option>
            <option value="player">The player</option>
          </select>
        </label>
      </ResultForm>
      <ResultForm action={staffGrantItem} submit="Grant item">
        <select name="character_id" required defaultValue="">
          <option value="" disabled>
            Character
          </option>
          {characters.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
        <select name="item_id" required defaultValue="">
          <option value="" disabled>
            Item
          </option>
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <input name="quantity" inputMode="numeric" defaultValue="1" aria-label="Quantity" />
      </ResultForm>
      <ResultForm action={staffRecordCoins} submit="Record coins">
        <select name="character_id" required defaultValue="">
          <option value="" disabled>
            Character
          </option>
          {characters.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
        <input type="hidden" name="kind" value="adjustment" />
        <input name="gp" inputMode="numeric" defaultValue="0" aria-label="Gold change" />
        <input name="note" placeholder="Note" />
      </ResultForm>
      <ResultForm action={staffGrantDowntime} submit="Grant downtime">
        <select name="character_id" required defaultValue="">
          <option value="" disabled>
            Character
          </option>
          {characters.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
        <input name="amount" inputMode="numeric" defaultValue={settings.downtimePerSession} aria-label="Downtime amount" />
        <input type="hidden" name="reason" value="Session attendance" />
      </ResultForm>
      {requests.map((row) => (
        <ResultForm key={row.id} action={staffResolveInventoryRequest} submit="Approve">
          <input type="hidden" name="request_id" value={row.id} />
          <input type="hidden" name="approve" value="yes" />
          <p>
            {row.characterName} · {row.kind}
          </p>
        </ResultForm>
      ))}
      {goals
        .filter((goal) => goal.successes >= goal.required)
        .map((goal) => (
          <ResultForm key={goal.id} action={staffCompleteDowntimeGoal} submit="Mark goal complete">
            <input type="hidden" name="goal_id" value={goal.id} />
            <p>
              {goal.characterName} · {goal.title}
            </p>
          </ResultForm>
        ))}
    </section>
  );
}
