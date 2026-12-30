# Session loot review

After each session, an outside assistant writes a JSON batch of items and coins. The batch is staged for review. A DM or admin opens `/dm/loot`, fixes owners, includes or skips lines, and approves once. Approval writes the existing inventory and coin tables. A second approval of the same batch changes nothing.

This repository is public. Use fictional names in examples. Do not paste real session notes, player emails, or secrets.

The loot review migration is `supabase/migrations/20261230230000_archivist_loot_review.sql`. Do not apply it to a hosted database until John says so.

## Who can do what

- Staging writes a pending batch. It does not change inventory or coins.
- Review, approval, dismiss, and export are for the DM and admins, the same people who can open `/dm`.
- Players, curators, and approvers cannot read or change loot batches.
- A database operator can stage. That path cannot approve.

## Batch format

One object, or an array of objects:

```json
{
  "session_slug": "lantern-ford-2026-12-12",
  "session_date": "2026-12-12",
  "title": "The Lantern Ford",
  "squad_label": "North Watch",
  "source_note": "fictional-example.json",
  "lines": [
    {
      "line_key": "01-rope",
      "kind": "item",
      "item_name": "Silk rope",
      "quantity": 1,
      "owner_type": "squad",
      "squad_name": "North Watch",
      "owner_label": "North Watch",
      "source_quote": "The squad recovered a coil of silk rope from the ford cache.",
      "award_quote": "Take the rope. The ford is slick.",
      "award_time": "1:12:04",
      "acceptance_quote": "I have it.",
      "acceptance_time": "1:12:20",
      "image_url": "https://example.test/silk-rope.png",
      "dndbeyond_url": "https://www.dndbeyond.com/equipment/fictional-silk-rope",
      "dndbeyond_kind": "homebrew",
      "decision": "include"
    },
    {
      "line_key": "02-mira-silver",
      "kind": "coin",
      "coin_kind": "loot",
      "sp": 12,
      "owner_type": "character",
      "character_name": "Mira Vale",
      "owner_label": "Mira Vale",
      "source_quote": "Mira took twelve silver from the toll box.",
      "decision": "include"
    },
    {
      "line_key": "03-unknown-map",
      "kind": "item",
      "item_name": "Folded river map",
      "quantity": 1,
      "owner_type": "unassigned",
      "question": "Who keeps the map?",
      "decision": "include"
    }
  ]
}
```

Required batch fields: `session_slug`, `session_date`. `title` defaults to the slug.

Each line needs `line_key` and `kind` (`item` or `coin`). Item lines need `item_name`. Coin lines use `cp`, `sp`, `ep`, `gp`, and `pp`. Optional fields: `quantity`, `coin_kind`, `owner_type` (`character`, `squad`, `company`, `unassigned`), `character_name`, `squad_name`, `owner_label`, `source_quote`, `source_time`, `question`, `decision` (`include` or `skip`).

A line may also carry:

- `award_quote` and `award_time`: the DM giving the item or coins
- `acceptance_quote` and `acceptance_time`: the player accepting
- `image_url`: an `https` image link
- `dndbeyond_url`: an `https` link on `dndbeyond.com` or `www.dndbeyond.com`
- `dndbeyond_kind`: `official` or `homebrew`, required when a D&D Beyond URL is present

`http` links are rejected. A D&D Beyond URL on any other host is rejected.

If a character or squad name does not match a current row, the line stages as unassigned. The DM picks the owner on `/dm/loot`. Re-staging a pending batch with the same `session_slug` updates matching `line_key` rows and keeps their ids. An approved or dismissed batch is left alone.

## Stage a batch

Paste the JSON into the box on `/dm/loot` and choose Stage for review.

A database operator can also stage without signing in as a DM:

```bash
node --experimental-strip-types scripts/session-loot/stage-sql.ts batch.json
```

Run the printed SQL in the SQL editor or with `psql` as the database owner. That SQL calls `operator_stage_loot_batch`. The function is not granted to `anon` or `authenticated`. It stages only. It cannot approve, skip, or write inventory.

Do not set JWT claims to impersonate a staff user.

## Review and approve

On `/dm/loot`, for each pending line, set the owner and Include or Skip, then Save line. The same form can correct the award quote, acceptance quote, image URL, and D&D Beyond link. A DM or admin may also upload a JPEG, PNG, or WebP for that line. Approval stays blocked while an included line has no owner. Approve this session writes included lines to inventory and the coin log. Item awards keep the quotes, image, and D&D Beyond link on the character item. The owner sees them in the item drawer on the character sheet.

## Export approved rows

After approval, `/dm/loot` offers Download CSV and Download JSON. The same files are:

- `/dm/loot/export?format=csv`
- `/dm/loot/export?format=json`

Each applied line includes stable ids: `line_id`, `batch_id`, `session_slug`, `line_key`, and `applied_ref` (the inventory row or coin transaction). The export also includes award and acceptance quotes, image URL or storage path, and the D&D Beyond URL and mark. Re-exporting the same approved lines returns the same ids, so an outside ledger can record those rows once.
