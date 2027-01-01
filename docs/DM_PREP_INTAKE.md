# Prep intake contract

Locked prep is sent server to server. There is no Google sign-in.

## Configure the secret

1. Set `EMC_DM_PREP_INTAKE_SECRET` to a value of at least 16 characters.
2. Apply `supabase/migrations/20261230234500_dm_live_dashboard.sql` only after review. This repo change does not apply it.
3. Store the SHA-256 hash of that value in SQL. Do not store the secret itself:

```sql
update public.dm_prep_intake_runtime
set write_secret_hash = encode(sha256(convert_to('<EMC_DM_PREP_INTAKE_SECRET>', 'UTF8')), 'hex')
where id = 1;
```

If the environment secret is unset or shorter than 16 characters, the endpoint returns `503` and `Prep intake is not configured.` A missing or wrong bearer returns `401`.

The compare is constant-time, following the site seat-hold secret pattern. The app calls `dm_prep_intake` with the anon key. The write secret is the gate. No service-role key is required.

## Request

`POST /api/dm/prep-intake`

- Header: `Authorization: Bearer $EMC_DM_PREP_INTAKE_SECRET`
- Body: `multipart/form-data`
  - `file`: the `.docx`
  - `source_doc_id`: the Google Doc id

```bash
curl -sS -X POST "$APP_ORIGIN/api/dm/prep-intake" \
  -H "Authorization: Bearer $EMC_DM_PREP_INTAKE_SECRET" \
  -F "source_doc_id=FICTIONAL_FIXTURE" \
  -F "file=@src/fixtures/dm-dashboard/fictional-prep.docx;type=application/vnd.openxmlformats-officedocument.wordprocessingml.document"
```

## Matching

Intake requires `Status: LOCKED`. It matches one company session by session date and start time in America/Denver. Squads disambiguate when more than one session shares that time. Matching is alias-aware and ignores capitalization and punctuation. `RBM`, `RBMS`, `Red Bull Monster Squad`, and `Red Bull Monster` match the RBM squad. `CCC`, `Cold Cut Crew`, and `Cold Cut` match the CCC squad. A squad also matches its stored name and short code. The alias list lives in `public.dm_squad_aliases`. Apply `supabase/migrations/20270101011500_dm_squad_alias_matching.sql` before relying on the new aliases. This repo change does not apply that migration. A session with no squad does not match every squad, and an unknown squad does not fall back to every session that day. If the match is not unique, the file waits in the DM inbox, and the DM can assign it to a session.

`Sessions: all` with a session date attaches the doc to every session that day. Each session keeps its own live state. Sending the same file again updates every one of those sessions.

The same content hash is reused. If that file is an older version and play has not started, intake activates it again. If play has started, the response says the older file was not activated.

If play has already started, the new file is stored as `pending`. The DM accepts it with one tap. Live scene, clock, notes, reveals, and decisions stay.

If parsing fails or the session is not unique, the file goes to the private DM inbox and the response is an error.

## Response

Success:

```json
{
  "ok": true,
  "reused": false,
  "inbox": false,
  "session_id": "…",
  "version_id": "…",
  "status": "active",
  "warnings": [],
  "error": null
}
```

`status` is `active` or `pending`. Warnings are parse notes such as a missing People line or an unresolved link.

Unmatched or unreadable:

```json
{
  "ok": false,
  "inbox": true,
  "error": "No session matches that date.",
  "warnings": []
}
```

Intake never reveals anything to players. Manual upload on `/dm/live` remains the fallback.
