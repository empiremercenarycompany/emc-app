#!/usr/bin/env node
// Preload private DM sounds through the intake secret. One file per request.
// Does not need a database URL or a service role key.

import { readFileSync } from "node:fs";
import path from "node:path";

const manifestPath = process.argv[2];
const origin = process.env.APP_ORIGIN?.replace(/\/$/, "");
const secret = process.env.EMC_DM_PREP_INTAKE_SECRET?.trim();
if (!manifestPath || !origin || !secret) {
  console.error("Set APP_ORIGIN and EMC_DM_PREP_INTAKE_SECRET, then pass a preload JSON file.");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const root = process.cwd();

for (const file of manifest.files ?? []) {
  const filePath = path.join(root, manifest.directory, file.file);
  const bytes = readFileSync(filePath);
  if (bytes.byteLength > 4 * 1024 * 1024) {
    console.error(`${file.file} is over 4 MB. Split or shorten it before preload.`);
    process.exit(1);
  }
  const body = new FormData();
  body.set("key", file.key);
  body.set("title", file.title);
  body.set("author", file.author ?? "");
  body.set("source", file.source ?? file.sourceUrl ?? "");
  body.set("license", file.license ?? "");
  body.set("license_url", file.licenseUrl ?? "");
  body.set("attribution", file.attribution ?? "");
  body.set("file", new Blob([bytes]), file.file);
  const response = await fetch(`${origin}/api/dm/sound-preload`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) {
    console.error(`${file.file}: ${result.error ?? response.status}`);
    process.exit(1);
  }
  console.log(`Stored ${file.key}`);
}

console.log(`Loaded ${(manifest.files ?? []).length} sounds.`);
