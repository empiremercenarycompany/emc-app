# Friday check-in reminder

The sender is `POST /api/cron/friday-nudge`. It requires `Authorization: Bearer $CRON_SECRET`.

It sends nothing unless `FRIDAY_NUDGE_ENABLED` is exactly `true`. The default is off. Tests use a fake transport and do not send mail.

The subject and body are placeholders in `src/lib/notify/friday-nudge.ts`. Do not add a schedule to `vercel.json`, and do not turn the flag on, until John approves that wording. After that approval, add the schedule and ship the flag in the same change.
