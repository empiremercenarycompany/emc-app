"use client";

import { useState } from "react";
import { assignInboxPrep, previewPrepUpload, savePrepUpload } from "@/lib/actions/dm-dashboard";
import type { PrepSnapshot } from "@/lib/dm-dashboard/types";
import { RichText } from "@/components/dm-dashboard/rich-text";

export function LiveImport({
  sessions,
  squads,
  inbox,
}: {
  sessions: { id: string; label: string }[];
  squads: { id: string; name: string }[];
  inbox: { id: string; filename: string; error: string }[];
}) {
  const [preview, setPreview] = useState<PrepSnapshot | null>(null);
  const [diff, setDiff] = useState<string[]>([]);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [unmapped, setUnmapped] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? "");
  const [squadPick, setSquadPick] = useState<string[]>(squads.slice(0, 1).map((squad) => squad.id));

  return (
    <section className="card mt-4">
      <h2>Manual upload</h2>
      <p>Preview writes nothing. Resolve comments and suggestions in the doc before export.</p>
      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!file) return;
          const data = new FormData();
          data.set("file", file);
          data.set("session_id", sessionId);
          const result = await previewPrepUpload(data);
          if (!("preview" in result)) {
            setError("error" in result ? result.error : "Preview failed.");
            setPreview(null);
            return;
          }
          setError(null);
          setPreview(result.preview);
          setDiff(result.diff);
          setUnmatched(result.unmatched);
          setUnmapped(result.unmapped);
        }}
      >
        <input
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <label>
          Session
          <select value={sessionId} onChange={(event) => setSessionId(event.target.value)}>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Squads</legend>
          {squads.map((squad) => (
            <label key={squad.id} className="mr-3">
              <input
                type="checkbox"
                checked={squadPick.includes(squad.id)}
                onChange={(event) =>
                  setSquadPick((current) => (event.target.checked ? [...current, squad.id] : current.filter((id) => id !== squad.id)))
                }
              />{" "}
              {squad.name}
            </label>
          ))}
        </fieldset>
        <button type="submit">Preview</button>
      </form>
      {error ? <p className="notice">{error}</p> : null}
      {preview ? (
        <div className="mt-3">
          <p>
            {preview.header.title} · {preview.header.startTime ?? "no start"} · {preview.scenes.length} scenes
          </p>
          {diff.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {preview.warnings.map((warning) => (
            <p key={warning.message} className="text-mute">
              {warning.message}
            </p>
          ))}
          {unmatched.length ? <p>Unmatched names: {unmatched.join(", ")}</p> : <p>Every named person and place matched a record.</p>}
          {unmapped.length ? <p>Unassigned sound cues: {unmapped.join(", ")}. Import does not play audio.</p> : null}
          <RichText paragraphs={preview.scenes[0]?.paragraphs.slice(0, 8) ?? []} />
          <button
            type="button"
            className="mt-2"
            onClick={async () => {
              if (!file) return;
              const data = new FormData();
              data.set("file", file);
              data.set("session_id", sessionId);
              data.set("squad_ids", squadPick.join(","));
              const result = await savePrepUpload(data);
              if ("error" in result) setError(result.error);
              else window.location.href = `/dm/live/${sessionId}`;
            }}
          >
            Save prep
          </button>
          <button type="button" className="secondary mt-2" onClick={() => setPreview(null)}>
            Cancel
          </button>
        </div>
      ) : null}
      <h2 className="mt-4">Inbox</h2>
      {inbox.length === 0 ? <p className="text-mute">No unmatched prep.</p> : null}
      <ul className="mt-2 flex flex-col gap-2">
        {inbox.map((item) => (
          <li key={item.id}>
            <p>{item.filename}</p>
            <p className="text-mute">{item.error}</p>
            <form
              className="mt-2 flex flex-col gap-2"
              action={async (formData) => {
                formData.set("inbox_id", item.id);
                formData.set("session_id", sessionId);
                formData.set("squad_ids", squadPick.join(","));
                const result = await assignInboxPrep(formData);
                if ("error" in result) setError(result.error);
                else window.location.href = `/dm/live/${sessionId}`;
              }}
            >
              <button type="submit">Assign to selected session</button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
