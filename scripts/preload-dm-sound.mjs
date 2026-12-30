#!/usr/bin/env node
// Load private DM sounds and cue mappings from a local JSON file.
// Uses DATABASE_URL, or the local postgres socket. Does not print audio bytes.

import { readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const manifestPath = process.argv[2];
if (!manifestPath) {
  console.error("Pass a preload JSON file.");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const root = process.cwd();

function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function run(sql) {
  const url = process.env.DATABASE_URL;
  const result = url
    ? spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" })
    : spawnSync("sudo", ["-u", "postgres", "psql", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

const guild = run(`select id from public.guilds where slug = ${sqlLiteral(manifest.guildSlug || "emc")} limit 1;`)
  .split("\n")
  .map((line) => line.trim())
  .find((line) => /^[0-9a-f-]{36}$/i.test(line));
if (!guild) {
  console.error("Company not found.");
  process.exit(1);
}

const ids = new Map();
for (const file of manifest.files ?? []) {
  const bytes = readFileSync(path.join(root, manifest.directory, file.file));
  if (bytes.byteLength > 4 * 1024 * 1024) {
    console.error(`${file.file} is over 4 MB.`);
    process.exit(1);
  }
  const hex = `\\x${bytes.toString("hex")}`;
  run(`
    insert into public.dm_sound_assets (guild_id, title, author, license, license_url, mime, byte_size, bytes, starter_key)
    values (${sqlLiteral(guild)}, ${sqlLiteral(file.title)}, ${sqlLiteral(file.author || "")}, ${sqlLiteral(file.license)}, ${sqlLiteral(file.licenseUrl || "")}, 'audio/wav', ${bytes.byteLength}, '${hex}', ${sqlLiteral(file.key)})
    on conflict (guild_id, starter_key) do update set title = excluded.title, bytes = excluded.bytes, byte_size = excluded.byte_size;
  `);
  const id = run(`select id from public.dm_sound_assets where guild_id = ${sqlLiteral(guild)} and starter_key = ${sqlLiteral(file.key)};`)
    .split("\n")
    .map((line) => line.trim())
    .find((line) => /^[0-9a-f-]{36}$/i.test(line));
  ids.set(file.key, id);
}

for (const mapping of manifest.mappings ?? []) {
  const asset = ids.get(mapping.file);
  const key = String(mapping.cue).trim().replace(/\s+/g, " ").toLowerCase();
  run(`
    insert into public.dm_sound_mappings (guild_id, cue_type, cue_key, cue_label, asset_id)
    values (${sqlLiteral(guild)}, ${sqlLiteral(mapping.type)}, ${sqlLiteral(key)}, ${sqlLiteral(mapping.cue)}, ${sqlLiteral(asset)})
    on conflict (guild_id, cue_type, cue_key) do update set asset_id = excluded.asset_id, cue_label = excluded.cue_label, updated_at = now();
  `);
}

if (manifest.combat && ids.get(manifest.combat)) {
  run(`
    insert into public.dm_sound_settings (guild_id, combat_asset_id)
    values (${sqlLiteral(guild)}, ${sqlLiteral(ids.get(manifest.combat))})
    on conflict (guild_id) do update set combat_asset_id = excluded.combat_asset_id, updated_at = now();
  `);
}

console.log(`Loaded ${ids.size} sounds.`);
