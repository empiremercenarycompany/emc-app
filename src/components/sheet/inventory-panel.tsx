"use client";

import { useState } from "react";
import {
  addCatalogItem,
  requestInventoryChange,
  setItemAttuned,
  setItemContainer,
  setItemEquipped,
  useConsumable as markConsumableUsed,
  withdrawInventoryRequest,
} from "@/lib/actions/inventory";
import { gpTotalLabel } from "@/lib/rules/coins";
import { carryingCapacity, carrySize } from "@/lib/rules/carry";
import { attunedCount, carriedWeight, type SheetItem } from "@/lib/rules/inventory";
import type { SheetInventory } from "@/lib/inventory-load";
import type { PlayState } from "@/lib/rules/play-state";
import { DetailDrawer } from "@/components/sheet/detail-drawer";
import { LootImage } from "@/components/loot-image";

export function InventoryPanel({
  characterId,
  inventory,
  play,
  strength,
  species,
  readOnly,
  onPlay,
  onItems,
}: {
  characterId: string | null;
  inventory: SheetInventory;
  play: PlayState;
  strength: number;
  species: string | null;
  readOnly: boolean;
  onPlay: (play: PlayState) => void;
  onItems: (items: SheetItem[]) => void;
}) {
  const [note, setNote] = useState(inventory.notes.join("\n"));
  const [openId, setOpenId] = useState<string | null>(null);
  const held = inventory.items.filter((item) => item.status === "held");
  const containers = held.filter((item) => item.container);
  const weight = carriedWeight(held);
  const capacity = carryingCapacity(strength, carrySize(species, (species ?? "").toLowerCase() === "goliath"));
  const coins = inventory.settings.playerCoinEdits
    ? { cp: play.cp, sp: play.sp, ep: play.ep, gp: play.gp, pp: play.pp }
    : inventory.coins;

  async function equip(item: SheetItem, equipped: boolean) {
    onItems(inventory.items.map((row) => (row.id === item.id ? { ...row, equipped } : row)));
    let next = play;
    if (item.armorId) next = { ...next, armorId: equipped ? item.armorId : "none" };
    if (item.shield) next = { ...next, shield: equipped };
    if (item.weaponId) {
      const weapons = equipped
        ? Array.from(new Set([...next.weaponIds, item.weaponId]))
        : next.weaponIds.filter((id) => id !== item.weaponId);
      next = { ...next, weaponIds: weapons.length > 0 ? weapons : ["unarmed"] };
    }
    if (next !== play) onPlay(next);
    if (characterId) await setItemEquipped(item.id, equipped);
  }

  return (
    <div className="flex flex-col gap-3 sheet-doc">
      <article className="paper">
        <h3 className="sheet-abilities-title">Coins</h3>
        {inventory.settings.playerCoinEdits && !readOnly ? (
          <div className="sheet-split">
            {(
              [
                ["cp", "Copper"],
                ["sp", "Silver"],
                ["ep", "Electrum"],
                ["gp", "Gold"],
                ["pp", "Platinum"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  inputMode="numeric"
                  aria-label={label}
                  value={play[key]}
                  onChange={(event) => onPlay({ ...play, [key]: Math.max(0, Math.floor(Number(event.target.value) || 0)) })}
                />
              </label>
            ))}
          </div>
        ) : (
          <ul className="coin-grid">
            <li>
              <span>GP</span>
              <strong>{coins.gp}</strong>
            </li>
            <li>
              <span>SP</span>
              <strong>{coins.sp}</strong>
            </li>
            <li>
              <span>CP</span>
              <strong>{coins.cp}</strong>
            </li>
            {coins.ep > 0 ? (
              <li>
                <span>EP</span>
                <strong>{coins.ep}</strong>
              </li>
            ) : null}
            {coins.pp > 0 ? (
              <li>
                <span>PP</span>
                <strong>{coins.pp}</strong>
              </li>
            ) : null}
          </ul>
        )}
        <p className="sheet-note">About {gpTotalLabel(coins)} GP.</p>
        {!inventory.settings.playerCoinEdits && characterId && !readOnly ? (
          <form
            className="sheet-split"
            action={async (formData) => {
              await requestInventoryChange(formData);
            }}
          >
            <input type="hidden" name="character_id" value={characterId} />
            <input type="hidden" name="kind" value="coin" />
            <label>
              Gold change
              <input name="gp" inputMode="numeric" defaultValue="0" />
            </label>
            <label>
              Note
              <input name="note" />
            </label>
            <button type="submit" className="secondary">
              Request coin change
            </button>
          </form>
        ) : null}
      </article>

      <article className="paper">
        <h3 className="sheet-abilities-title">Carried items</h3>
        <p className="sheet-note">Attuned {attunedCount(held)} / 3</p>
        {held.length === 0 ? <p className="text-mute">No structured items yet. Armor and weapons on the table card still set AC and attacks.</p> : null}
        <ul className="feature-list">
          {held.map((item) => (
            <li key={item.id} className="inventory-row">
              <button type="button" className="inventory-open" onClick={() => setOpenId(item.id)}>
                <span>
                  {item.name}
                  {item.quantity > 1 ? ` · ${item.quantity}` : ""}
                </span>
                <span className="inventory-state">
                  {item.equipped ? "Equipped" : item.attuned ? "Attuned" : item.containerId ? "Stored" : "Carried"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="sheet-note">
          Carrying {weight} lb. {capacity.detail}
        </p>
        {held.length === 0 && inventory.notes.length > 0 ? (
          <ul className="feature-list">
            {inventory.notes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </article>

      {characterId && !readOnly ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">{inventory.settings.playerItemAdds ? "Add an item" : "Request an item"}</h3>
          <form
            action={async (formData) => {
              if (inventory.settings.playerItemAdds) await addCatalogItem(formData);
              else await requestInventoryChange(formData);
            }}
          >
            <input type="hidden" name="character_id" value={characterId} />
            <input type="hidden" name="kind" value="item" />
            <label>
              Catalog item
              <select name="item_id" required defaultValue="">
                <option value="" disabled>
                  Choose an item
                </option>
                {inventory.catalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity
              <input name="quantity" inputMode="numeric" defaultValue="1" />
            </label>
            <button type="submit" className="secondary">
              {inventory.settings.playerItemAdds ? "Add item" : "Request item"}
            </button>
          </form>
        </article>
      ) : null}

      {inventory.requests.filter((row) => row.status === "pending").length > 0 ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Pending requests</h3>
          <ul className="feature-list">
            {inventory.requests
              .filter((row) => row.status === "pending")
              .map((row) => (
                <li key={row.id}>
                  {row.kind} request
                  {characterId && !readOnly ? (
                    <button type="button" className="secondary" onClick={() => void withdrawInventoryRequest(row.id)}>
                      Withdraw
                    </button>
                  ) : null}
                </li>
              ))}
          </ul>
        </article>
      ) : null}

      {inventory.holdings ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Squad and Company</h3>
          <p className="sheet-note">Read-only. These holdings are not moved from this sheet.</p>
          <p>
            {inventory.holdings.squadName ?? "Squad"} purse · Gold {inventory.holdings.squadPurse.gp}
          </p>
          <p>Company purse · Gold {inventory.holdings.companyPurse.gp}</p>
          {inventory.settings.playerSplitVisible ? (
            <p className="sheet-note">
              Split {inventory.settings.splitPersonal} / {inventory.settings.splitSquad} / {inventory.settings.splitCompany}
            </p>
          ) : null}
          <ul className="feature-list">
            {inventory.holdings.squadItems.map((item) => (
              <li key={`squad-${item.name}`}>
                Squad · {item.name} · {item.quantity}
              </li>
            ))}
            {inventory.holdings.companyItems.map((item) => (
              <li key={`company-${item.name}`}>
                Company · {item.name} · {item.quantity}
              </li>
            ))}
          </ul>
        </article>
      ) : null}

      <article className="paper">
        <h3 className="sheet-abilities-title">Personal notes</h3>
        <p className="sheet-note">Notes stay notes. They do not add items, coins, or traits.</p>
        <textarea
          aria-label="Personal notes"
          readOnly={readOnly}
          value={note}
          onChange={(event) => {
            const text = event.target.value;
            setNote(text);
            onPlay({
              ...play,
              gear: text
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .slice(0, 40),
            });
          }}
        />
      </article>
      {openId ? (
        <DetailDrawer
          title={held.find((item) => item.id === openId)?.name ?? "Item"}
          eyebrow="Inventory"
          onClose={() => setOpenId(null)}
        >
          {(() => {
            const item = held.find((row) => row.id === openId);
            if (!item) return null;
            return (
              <div className="inventory-drawer">
                <p className="sheet-note">
                  {item.quantity} · {item.weight} lb
                  {item.equipped ? " · Equipped" : ""}
                  {item.attuned ? " · Attuned" : ""}
                </p>
                {item.awardQuote ? (
                  <p className="sheet-note">
                    Award: {item.awardQuote}
                    {item.awardTime ? ` · ${item.awardTime}` : ""}
                  </p>
                ) : null}
                {item.acceptanceQuote ? (
                  <p className="sheet-note">
                    Accepted: {item.acceptanceQuote}
                    {item.acceptanceTime ? ` · ${item.acceptanceTime}` : ""}
                  </p>
                ) : null}
                {item.imageSrc ? <LootImage src={item.imageSrc} /> : null}
                {item.dndbeyondUrl ? (
                  <p className="sheet-note">
                    <a href={item.dndbeyondUrl} rel="noreferrer">
                      D&D Beyond
                    </a>
                    {item.dndbeyondKind ? ` · ${item.dndbeyondKind}` : ""}
                  </p>
                ) : null}
                {readOnly ? null : (
                  <div className="pip-row">
                    <button type="button" className="secondary" onClick={() => void equip(item, !item.equipped)}>
                      {item.equipped ? "Unequip" : "Equip"}
                    </button>
                    {item.requiresAttunement ? (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          onItems(inventory.items.map((row) => (row.id === item.id ? { ...row, attuned: !row.attuned } : row)));
                          if (characterId) void setItemAttuned(item.id, !item.attuned);
                        }}
                      >
                        {item.attuned ? "Unattune" : "Attune"}
                      </button>
                    ) : null}
                    {item.kind === "consumable" ? (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          if (characterId) void markConsumableUsed(item.id);
                        }}
                      >
                        Mark used
                      </button>
                    ) : null}
                  </div>
                )}
                {!readOnly && containers.length > 0 && !item.container ? (
                  <label>
                    Store in
                    <select
                      aria-label={`Container for ${item.name}`}
                      value={item.containerId ?? ""}
                      onChange={(event) => {
                        const containerId = event.target.value || null;
                        onItems(inventory.items.map((row) => (row.id === item.id ? { ...row, containerId } : row)));
                        if (characterId) void setItemContainer(item.id, containerId);
                      }}
                    >
                      <option value="">Carried</option>
                      {containers.map((box) => (
                        <option key={box.id} value={box.id}>
                          {box.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            );
          })()}
        </DetailDrawer>
      ) : null}
    </div>
  );
}
