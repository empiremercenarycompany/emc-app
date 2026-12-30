# Prep intake contract

Locked prep is sent server to server. There is no Google sign-in.

## Configure the secret

1. Set `EMC_DM_PREP_INTAKE_SECRET` to a value of at least 16 characters.
2. Apply `supabase/migrations/20261230234500_dm_live_dashboard.sql` only after review. This repo change does not apply it.
3. Set the same value in SQL:

```sql
update public.dm_prep_intake_runtime
set write_secret = '<EMC_DM_PREP_INTAKE_SECRET>'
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

Intake reads session date, start time, and squads from the doc. One matching company session becomes the active prep. The same content hash is reused and does not create a second version.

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
