import { LootImage } from "@/components/loot-image";
import { ResultForm } from "@/components/result-form";
import { approveLootBatch, dismissLootBatch, setLootLine, stageLootBatch, uploadLootImage } from "@/lib/actions/loot";

export type LootLineView = {
  id: string;
  kind: string;
  label: string;
  ownerType: string;
  characterId: string | null;
  squadId: string | null;
  ownerLabel: string | null;
  sourceQuote: string | null;
  sourceTime: string | null;
  question: string | null;
  awardQuote: string | null;
  awardTime: string | null;
  acceptanceQuote: string | null;
  acceptanceTime: string | null;
  imageUrl: string | null;
  imageSrc: string | null;
  dndbeyondUrl: string | null;
  dndbeyondKind: string | null;
  decision: string;
  status: string;
};

export type LootBatchView = {
  id: string;
  title: string;
  sessionDate: string;
  squadLabel: string | null;
  sourceNote: string | null;
  status: string;
  lines: LootLineView[];
};

function ownerValue(line: LootLineView): string {
  if (line.ownerType === "character" && line.characterId) return `character:${line.characterId}`;
  if (line.ownerType === "squad" && line.squadId) return `squad:${line.squadId}`;
  if (line.ownerType === "company") return "company";
  return "unassigned";
}

function LineDetails({ line }: { line: LootLineView }) {
  return (
    <>
      {line.sourceQuote ? <p className="sheet-note">{line.sourceQuote}</p> : null}
      {line.awardQuote ? (
        <p className="sheet-note">
          Award: {line.awardQuote}
          {line.awardTime ? ` · ${line.awardTime}` : ""}
        </p>
      ) : null}
      {line.acceptanceQuote ? (
        <p className="sheet-note">
          Accepted: {line.acceptanceQuote}
          {line.acceptanceTime ? ` · ${line.acceptanceTime}` : ""}
        </p>
      ) : null}
      {line.imageSrc ? <LootImage src={line.imageSrc} /> : null}
      {line.dndbeyondUrl ? (
        <p className="sheet-note">
          <a href={line.dndbeyondUrl} rel="noreferrer">
            D&D Beyond
          </a>
          {line.dndbeyondKind ? ` · ${line.dndbeyondKind}` : ""}
        </p>
      ) : null}
    </>
  );
}

export function LootReview({
  batches,
  characters,
  squads,
}: {
  batches: LootBatchView[];
  characters: { id: string; name: string }[];
  squads: { id: string; name: string }[];
}) {
  const pending = batches.filter((batch) => batch.status === "pending");
  const reviewed = batches.filter((batch) => batch.status !== "pending");
  const approvedCount = reviewed.filter((batch) => batch.status === "approved").length;
  return (
    <>
      <section className="paper">
        <h2>Waiting for your approval</h2>
        <p className="sheet-note">
          After each session, an outside assistant writes a JSON list of items and coins. Nothing reaches a character
          sheet until you approve. One approval adds every included line to the app.
        </p>
        {pending.length === 0 ? <p>No session loot is waiting.</p> : null}
        {pending.map((batch) => {
          const unresolved = batch.lines.filter((line) => line.decision === "include" && line.ownerType === "unassigned").length;
          return (
            <article key={batch.id} className="paper">
              <h3>{batch.title}</h3>
              <p className="sheet-note">
                {batch.sessionDate}
                {batch.squadLabel ? ` · ${batch.squadLabel}` : ""}
                {batch.sourceNote ? ` · ${batch.sourceNote}` : ""}
              </p>
              {batch.lines.map((line) => (
                <div key={line.id}>
                  <ResultForm
                    key={`${line.id}-${line.ownerType}-${line.characterId}-${line.squadId}-${line.decision}-${line.awardQuote}-${line.imageUrl}-${line.dndbeyondUrl}`}
                    action={setLootLine}
                    submit="Save line"
                    secondary
                  >
                    <input type="hidden" name="line_id" value={line.id} />
                    <p>
                      <strong>{line.label}</strong>
                      {line.sourceTime ? ` · ${line.sourceTime}` : ""}
                    </p>
                    <LineDetails line={line} />
                    {line.ownerLabel ? <p className="sheet-note">List says: {line.ownerLabel}</p> : null}
                    {line.question ? <p role="note">Question: {line.question}</p> : null}
                    <label>
                      Owner
                      <select name="owner" defaultValue={ownerValue(line)}>
                        <option value="unassigned">Not decided</option>
                        <option value="company">Company</option>
                        {squads.map((squad) => (
                          <option key={squad.id} value={`squad:${squad.id}`}>
                            Squad: {squad.name}
                          </option>
                        ))}
                        {characters.map((person) => (
                          <option key={person.id} value={`character:${person.id}`}>
                            {person.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Include
                      <select name="decision" defaultValue={line.decision}>
                        <option value="include">Include</option>
                        <option value="skip">Skip</option>
                      </select>
                    </label>
                    <label>
                      Award quote
                      <textarea name="award_quote" rows={2} defaultValue={line.awardQuote ?? ""} />
                    </label>
                    <label>
                      Award time
                      <input name="award_time" defaultValue={line.awardTime ?? ""} />
                    </label>
                    <label>
                      Acceptance quote
                      <textarea name="acceptance_quote" rows={2} defaultValue={line.acceptanceQuote ?? ""} />
                    </label>
                    <label>
                      Acceptance time
                      <input name="acceptance_time" defaultValue={line.acceptanceTime ?? ""} />
                    </label>
                    <label>
                      Image URL
                      <input name="image_url" inputMode="url" defaultValue={line.imageUrl ?? ""} />
                    </label>
                    <label>
                      D&D Beyond URL
                      <input name="dndbeyond_url" inputMode="url" defaultValue={line.dndbeyondUrl ?? ""} />
                    </label>
                    <label>
                      D&D Beyond mark
                      <select name="dndbeyond_kind" defaultValue={line.dndbeyondKind ?? ""}>
                        <option value="">None</option>
                        <option value="official">Official</option>
                        <option value="homebrew">Homebrew</option>
                      </select>
                    </label>
                  </ResultForm>
                  <ResultForm action={uploadLootImage} submit="Upload image" secondary>
                    <input type="hidden" name="line_id" value={line.id} />
                    <label>
                      Upload image
                      <input type="file" name="image" accept="image/jpeg,image/png,image/webp" />
                    </label>
                  </ResultForm>
                </div>
              ))}
              {unresolved > 0 ? (
                <p role="note">
                  {unresolved} included {unresolved === 1 ? "line needs" : "lines need"} an owner, or set to skip.
                </p>
              ) : null}
              <ResultForm action={approveLootBatch} submit="Approve this session" primary confirmStep submitDisabled={unresolved > 0}>
                <input type="hidden" name="batch_id" value={batch.id} />
              </ResultForm>
              <ResultForm action={dismissLootBatch} submit="Dismiss this session" secondary confirmStep>
                <input type="hidden" name="batch_id" value={batch.id} />
              </ResultForm>
            </article>
          );
        })}
      </section>
      {reviewed.length > 0 ? (
        <section className="paper">
          <h2>Reviewed sessions</h2>
          {approvedCount > 0 ? (
            <p className="sheet-note">
              Approved lines keep the same line_id on every export, so an outside ledger can record the same rows.
            </p>
          ) : null}
          {approvedCount > 0 ? (
            <p>
              <a className="button primary" href="/dm/loot/export?format=csv">
                Download CSV
              </a>{" "}
              <a className="button secondary" href="/dm/loot/export?format=json">
                Download JSON
              </a>
            </p>
          ) : null}
          {reviewed.map((batch) => (
            <article key={batch.id}>
              <h3>
                {batch.title} · {batch.status}
              </h3>
              <p className="sheet-note">
                {batch.sessionDate}
                {batch.squadLabel ? ` · ${batch.squadLabel}` : ""}
              </p>
              {batch.lines.map((line) => (
                <div key={line.id}>
                  <p>
                    <strong>{line.label}</strong>
                  </p>
                  <LineDetails line={line} />
                </div>
              ))}
            </article>
          ))}
        </section>
      ) : null}
      <section className="paper">
        <h2>Stage a session list</h2>
        <p className="sheet-note">Paste the JSON batch. Staging never changes inventory.</p>
        <ResultForm action={stageLootBatch} submit="Stage for review">
          <textarea name="batch_json" rows={8} aria-label="Loot batch JSON" />
        </ResultForm>
      </section>
    </>
  );
}
