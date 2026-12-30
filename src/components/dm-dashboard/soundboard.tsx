"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadStarterSounds, saveCombatTrack, saveSoundMapping, uploadSoundAsset } from "@/lib/actions/dm-soundboard";
import { sceneCues, type SceneCue } from "@/lib/dm-dashboard/cues";
import { WebAudioBackend } from "@/lib/dm-dashboard/sound-backend";
import { SoundController, sceneSound, type SoundMapping } from "@/lib/dm-dashboard/sound-controller";
import type { PrepScene } from "@/lib/dm-dashboard/types";

export type SoundAsset = {
  id: string;
  title: string;
  author: string | null;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string | null;
};

export type SavedMapping = {
  type: "ambience" | "music" | "one-shot";
  key: string;
  label: string;
  assetId: string;
  assetIdB: string | null;
};

const VOLUME_KEY = "emc-dm-sound-volume";

export function Soundboard(props: {
  scene: PrepScene | undefined;
  squadId: string;
  hidden: boolean;
  assets: SoundAsset[];
  mappings: SavedMapping[];
  combatAssetId: string | null;
  allowStarterSounds: boolean;
}) {
  const backend = useRef<WebAudioBackend | null>(null);
  const controller = useRef<SoundController | null>(null);
  const [follow, setFollow] = useState(true);
  const [combat, setCombat] = useState(false);
  const [volume, setVolume] = useState(60);
  const [muted, setMuted] = useState(false);
  const [settings, setSettings] = useState(false);
  const [status, setStatus] = useState("");
  const cues = props.scene ? sceneCues(props.scene) : [];
  const mappings: SoundMapping[] = useMemo(
    () =>
      props.mappings.map((mapping) => ({
        type: mapping.type,
        key: mapping.key,
        urls: [mapping.assetId, mapping.assetIdB].filter((id): id is string => Boolean(id)).map((id) => `/api/dm/sound/${id}`),
      })),
    [props.mappings],
  );

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(VOLUME_KEY));
    if (Number.isFinite(saved)) setVolume(Math.min(100, Math.max(0, saved)));
    backend.current = new WebAudioBackend();
    controller.current = new SoundController(backend.current, mappings, props.combatAssetId ? [`/api/dm/sound/${props.combatAssetId}`] : []);
    controller.current.setVolume((Number.isFinite(saved) ? saved : 60) / 100);
    return () => controller.current?.stopAll();
    // The controller is created once for the live session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controller.current?.setMappings(mappings, props.combatAssetId ? [`/api/dm/sound/${props.combatAssetId}`] : []);
  }, [mappings, props.combatAssetId]);

  useEffect(() => {
    controller.current?.stopAll();
    setCombat(false);
  }, [props.squadId]);

  useEffect(() => {
    if (!props.scene) return;
    void controller.current?.sceneChanged(sceneSound(cues));
    setCombat(false);
    // Scene identity is the trigger. Cue text is read from the current scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.scene?.id]);

  function mapped(cue: SceneCue): boolean {
    return props.mappings.some((mapping) => mapping.type === cue.type && mapping.key === cue.key);
  }

  if (props.hidden) {
    return (
      <button
        type="button"
        onClick={() => {
          controller.current?.stopAll();
          setCombat(false);
        }}
      >
        Stop
      </button>
    );
  }

  return (
    <section className="dm-sound-bar" aria-label="Soundboard">
      <div className="dm-live-nav">
        <button
          type="button"
          onClick={() => {
            if (!props.scene) return;
            void controller.current?.playScene(sceneSound(cues)).then(() => setStatus("Scene sound started."));
          }}
        >
          Play scene sound
        </button>
        {cues.map((cue) => (
          <button
            key={`${cue.type}:${cue.key}`}
            type="button"
            className={mapped(cue) ? "" : "secondary"}
            disabled={!mapped(cue)}
            onClick={() => {
              if (cue.type === "one-shot") void controller.current?.playOneShot(cue);
              else void controller.current?.toggleLayer(cue.type, cue);
            }}
          >
            {cue.name}
            {mapped(cue) ? "" : " · Not assigned"}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            void controller.current?.toggleCombat();
            setCombat((value) => !value);
          }}
        >
          {combat ? "End combat" : "Combat"}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            controller.current?.stopAll();
            setCombat(false);
          }}
        >
          Stop all
        </button>
        <label>
          <input
            type="checkbox"
            checked={follow}
            onChange={(event) => {
              setFollow(event.target.checked);
              controller.current?.setFollow(event.target.checked);
            }}
          />{" "}
          Sound follows scenes
        </label>
        <label>
          Volume
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              window.localStorage.setItem(VOLUME_KEY, String(next));
              controller.current?.setVolume(next / 100);
            }}
          />
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setMuted((value) => {
              controller.current?.setMuted(!value);
              return !value;
            });
          }}
        >
          {muted ? "Unmute" : "Mute"}
        </button>
        <button type="button" className="secondary" onClick={() => setSettings((value) => !value)}>
          Sound settings
        </button>
      </div>
      {status && !settings ? <p>{status}</p> : null}
      {settings ? (
        <div className="card mt-2">
          <h2>Sound settings</h2>
          <p>
            <a href="https://nova.syrinscape.com" rel="noreferrer">
              Open Syrinscape Nova
            </a>
          </p>
          {props.allowStarterSounds ? (
            <form
              action={async () => {
                const result = await loadStarterSounds();
                setStatus("error" in result ? result.error : "Starter sounds loaded.");
                if (!("error" in result)) window.location.reload();
              }}
            >
              <button type="submit">Load starter sounds</button>
            </form>
          ) : null}
          <form
            className="mt-2 flex flex-col gap-2"
            action={async (formData) => {
              const result = await uploadSoundAsset(formData);
              setStatus("error" in result ? result.error : "Sounds saved.");
              if (!("error" in result)) window.location.reload();
            }}
          >
            <input type="file" name="files" accept=".mp3,.m4a,.aac,.ogg,.wav,audio/*" multiple />
            <input name="title" placeholder="Title, or leave blank to use the file name" />
            <input name="author" placeholder="Author" />
            <input name="license" placeholder="License" />
            <label>
              <input type="checkbox" name="rights" value="yes" /> I have the right to use these files.
            </label>
            <button type="submit">Upload sounds</button>
          </form>
          <form
            className="mt-2"
            action={async (formData) => {
              const assetId = String(formData.get("asset_id") ?? "");
              const asset = props.assets.find((item) => item.id === assetId);
              if (asset) {
                const audio = new Audio(`/api/dm/sound/${asset.id}`);
                void audio.play();
              }
            }}
          >
            <label>
              Preview
              <select name="asset_id">
                {props.assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">Preview</button>
          </form>
          {cues.map((cue) => {
            const current = props.mappings.find((mapping) => mapping.type === cue.type && mapping.key === cue.key);
            return (
              <form
                key={`${cue.type}:${cue.key}`}
                className="mt-2"
                action={async (formData) => {
                  const result = await saveSoundMapping(formData);
                  setStatus("error" in result ? result.error : "Mapping saved.");
                  if (!("error" in result)) window.location.reload();
                }}
              >
                <input type="hidden" name="cue_type" value={cue.type} />
                <input type="hidden" name="cue_label" value={cue.name} />
                <label>
                  {cue.type}: {cue.name}
                  {current ? "" : " · Not assigned"}
                  <select name="asset_id" defaultValue={current?.assetId ?? ""}>
                    <option value="">Not assigned</option>
                    {props.assets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.title}
                      </option>
                    ))}
                  </select>
                </label>
                {cue.type === "ambience" ? (
                  <select name="asset_id_b" defaultValue={current?.assetIdB ?? ""}>
                    <option value="">No second file</option>
                    {props.assets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.title}
                      </option>
                    ))}
                  </select>
                ) : null}
                <button type="submit">Save mapping</button>
              </form>
            );
          })}
          <form
            className="mt-2"
            action={async (formData) => {
              const result = await saveCombatTrack(formData);
              setStatus("error" in result ? result.error : "Combat track saved.");
              if (!("error" in result)) window.location.reload();
            }}
          >
            <label>
              Default combat track
              <select name="asset_id" defaultValue={props.combatAssetId ?? ""}>
                <option value="">None</option>
                {props.assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">Save combat track</button>
          </form>
          <h3>Credits</h3>
          {props.assets.map((asset) => (
            <p key={asset.id}>
              {asset.title}
              {asset.author ? ` · ${asset.author}` : ""} · {asset.license}
              {asset.licenseUrl ? ` · ${asset.licenseUrl}` : ""}
              {asset.sourceUrl ? ` · ${asset.sourceUrl}` : ""}
            </p>
          ))}
          {status ? <p>{status}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
