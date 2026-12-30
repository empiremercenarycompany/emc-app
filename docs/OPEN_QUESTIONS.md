# Open questions

John has the final say. Decided lines record the 10/28 lock. Open lines are still config.

## Decided 10/28

- The 27 is a standard point buy. Scores stop at 15. The starting +2/+1 or three +1s are a background bonus and do not consume the 27. There is no further lifetime cap.
- Weekly cap is 4 earned, and 2 from any one pool. Attendance (2, any ability) is outside the cap. Weeks use America/Denver.
- Workouts bank Strength or Dexterity. Cardio may bank Constitution instead. Nutrition and sleep bank Constitution. Mental goals bank Intelligence or Wisdom. Social goals bank Charisma. The recruit places the exact ability. A saved Build plan is visible to the DM.
- Awards wait for a DM, admin, curator, or approver. Custom and prescribed logs bank the same. No real account is given the approver role.
- After the 27, the DM awards a temporary buff from the menu. Permanent ability grants are retired. Mustering Grant can still fill the remainder of the 27.
- Logs are visible to squad and Company unless the recruit opts out.
- Group goals pay a world effect, progress, or a narrative reward. Not loot.
- Pre-induction HP is 6 + Constitution modifier, plus Tough (+2, once, from the background feat or a human's Level 0 pick) and Dwarven Toughness (+1).
- Induction classes are fighter, barbarian, monk, rogue, ranger, and paladin. Spell tables stay empty.
- Skill labels: Arcana displays as Alchemy. Religion displays as Culture. The stored ids stay the rules names.
- Origin labels live in `src/lib/rules/pending-names.ts`. Display names: Make-Do, Hard to Drop, Field Patcher, Lucky Streak, Brawler, Rallying Song. Alert, Skilled, and Savage Attacker keep their names. Magic Initiate is disallowed. Stored feat ids stay Crafter, Tough, Healer, Lucky, Brawler, Musician, and the rest. A human's extra Level 0 feat is `HUMAN_ORIGIN_FEATS` in that file: Crafter, Skilled, Brawler, Musician, Tough, Savage Attacker, Alert. Lucky, Healer, and Magic Initiate stay off that list.
- Squad size is 6.
- Veteran tier from level 3 is no longer milestone XP. John, 2026-10-31: level 4 progress is 4 completed short-term steps of a long-term goal. The count stays on `scoring_config.level_four_steps_required`. Each finished step shows "Goal reward ready: see your DM". A DM or trainer records a buff (Heroic Inspiration, Advantage on one check, or Other) and a free-text story reward. Nothing is granted automatically. Levels 1–3 stay the milestone weeks.
- Sign-in is magic link. Discord and Google buttons are present and off.
- One Company for now. The guild tables can hold another company later.
- Bleakspire is a fortress with a small city around it. No other place description is written.
- Next adventure starts Saturday 2027-01-02. Posters launch 2027-01-04. Saturday 2026-10-31 is skipped. Times are 8–11 AM, 1–4 PM, and 7–10 PM America/Denver. Every slot is 16 and up, including 7–10 PM. Players who are 16 or 17 enlist themselves, with no guardian, and can choose any Saturday slot. If you're 16 or 17, Empire Strength and Fitness may ask you to sign the gym's waiver. Under 16 joins the teen waitlist. Teen nights will not happen unless there is a teen waitlist. Location: 1539 E Piper St, Idaho Falls, ID 83401. John, 2026-11-25.
- Pricing, John, Nov 23–24 2026: $120/month includes the Empire Strength and Fitness membership. $60/month is only for a current member who has given a membership number, after staff verify that number and switch the payment link. A lapsed gym membership moves back to $120. Former members and people who are not members yet pay $120. No payments are taken in the app. Once staff confirm the seat, they send a payment link. The Shieldmate $20 discount is assumed to apply to both prices. Whether EMC's Stripe collects the gym share of the $120 in full is still open. Squads use the clubhouse by January 2, 2027. The app does not name a clubhouse.
- Weekly check-in is compliance, not a second attribute bank. Score is 2/1/0. Cutoff is Friday 11:59 PM America/Denver. Discord formatters exist and do not send.
- A refund returns to the bank that paid: workouts, nutrition and sleep, mental, social, or attendance. A placement is provisional until a DM or trainer finalizes it in person. Only a finalized placement locks, and only once the next session starts. Provisional placements never lock. What you have not placed never locks.
- A player's own weekly check-in does not finalize anything. Only the in-person DM or trainer check-in does.
- Type is Bebas Neue for headlines, chrome, and buttons (all caps, weight 400). Nunito Sans is the body face (300 at 18px and up, 400 smaller, 600 for emphasis). Corleone Due is the sign-off accent only. EB Garamond is the Sirath journal. John, 12 Nov 2026; Brand Guide v3.2 retires Barlow. Corleone files stay gitignored and are added at deploy time. The license covers web and app use. The files stay out of the public repo.
- Player-facing species labels: `aasimar` is shown as Seraph, and `tiefling` as Inferni. Change those display names in `src/lib/rules/pending-names.ts`. The stored ids stay `aasimar` and `tiefling`. See `docs/SPECIES.md`.
- Clearance is a civic honor. Week 4 Known, week 10 Trusted, week 20 Vouched For, week 36 Honored, week 52 Esteemed of Bleakspire. Pillar of Bleakspire starts 26 weeks later and repeats every 26 weeks, numbered from II. Depth thresholds stay 60, 70, 80, 90, and 100. Unlock text stays empty.
- A player NPC note is approved only when `profiles.can_approve_lore` is true. An admin sets that in SQL. Other DMs can read a note and send it back. The flag defaults to false.
- The local test roster is the six officer sheets in `supabase/seed/roster.json`. Squads there are a placeholder. Final scores are stored even when they miss the recruit starting-array check. David's Druid class and the officers' spells are approved. Skill ids `arcana` and `religion` still display as Alchemy and Culture.
- The FINAL logo (13 Nov 2026, brand guide v3.4) replaces logo set v2. The full badge is the header, sign-in, and splash at about 128px and up. The small mark is the favicon, apple touch icon, PWA icons, and in-app marks under 128px. The parchment badge is retired. The files are not recolored.
- John, 2026-11-30: A mental goal is written as five answers, one for each CMART part (Clear, Measurable, Attainable, Relevant, Timed). A filled answer satisfies that part. The goal counts when every part is filled, while `scoring_config.mental_goal_cmart` is true. Set that flag false and a mental goal can count with parts still empty. The five yes/no columns stay the scoring record.

## Decided 2026-12-08

John approved the goals and check-ins bundle. The app now follows these:

- Every player keeps at least one goal. The first one is a three-tap flow. A mental goal still counts only when all five CMART answers are filled.
- A skipped check-in area is not applicable and counts as met. The stored week is always the Monday. The cutoff is Friday 11:59:59 PM America/Denver. Players do not see the score.
- Growth is created when a log qualifies and stays provisional until a coach seals it. `award_requires_approval` is false. The approval path still works for a log left pending.
- No Growth is awarded or sealed for a log dated before 2027-01-01, and only an active member of the first cohort earns it. The migration enrolls nobody.
- Weekly cap is 4. Per-pool cap is 2. Attendance is 2, outside those caps, inside the 27. The award window is 21 days. From week 8, a player behind pace adds 1 to each cap (`catchup_bonus`, default 1).
- Workout and goal logs are readable by the owner and staff. Squadmates see who filed a Friday check-in, not the answers. New characters default `share_logs` to false. New lifting sessions default private.
- The Friday reminder email is built and off until John approves the wording.

## Still open

- Open for John: "all of their Constitution points" is read as Constitution at `con_goal_score_min` (default 15, the buy cap) and nothing left to place from nutrition and sleep. The other reading is that the whole 27 must be spent. "Up to date" is a log of the chosen Constitution goal in the current company week, not the Friday check-in.

- Whether a weekly check-in should also create the attribute logs, or stay a separate tally. Table Muster creates the missing logs. A check-in submitted by the recruit still does not.
- An SVG of the mark.
- Ranks. Recruit, Sergeant, and Captain are placeholders.
- What each Clearance honor unlocks, and what the depth tiers are called. The unlock text stays empty.
- Milestone week boundary: level 2 from the first day of week 16, level 3 from the first day of week 32.
- `spend_only_at_session` is off.
- Officer NPC bot roles are V2. See `ROADMAP.md`.
