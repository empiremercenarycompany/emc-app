import Link from "next/link";
import { ResultForm } from "@/components/result-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page, Panel } from "@/components/ui";
import { markAttendance } from "@/lib/actions/activity";
import { advanceMilestone, saveCalendarEvent } from "@/lib/actions/campaign";
import { awardBuff } from "@/lib/actions/muster";
import { clearSessions, createSession, induct, setAppRole, setCohortSession, setCohortStart, setLevel, setSubclass } from "@/lib/actions/staff";
import { loadViewer, setupMessage } from "@/lib/company";
import { cohortAdventure, cohortBeginsLine, embeddedTitle, postedSessionLine } from "@/lib/rules/adventures";
import { calendarBlocks, nextSessionBlock, PLAYER_SCHEDULE_NOTE, type CalendarBlock, type SessionFocus } from "@/lib/rules/calendar";
import { COMPANY_ZONE, calendarDate, formatDate, formatMuster, parseDate } from "@/lib/rules/dates";
import { attendanceOpen, nextPostedSession, nextSessionCopy } from "@/lib/rules/table-sessions";
import { weeklyCapNotice } from "@/lib/pacing-config";
import { SaturdayHall } from "@/components/saturday-hall";
import { setSquadTable } from "@/lib/actions/staff";
import { SCHEDULE_PRICE_COPY } from "@/lib/rules/public-copy";
import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";
import { hallForApp, hallSessionLine, nextHallSessionDate, tableKey, yourTableLine } from "@/lib/rules/saturday-tables";
import { loadSaturdayHall } from "@/lib/saturday-board";
import type { CohortSession } from "@/lib/rules/progression";
import { createClient } from "@/lib/supabase/server";
import { isStaff } from "@/lib/types";

const KIND_LABEL: Record<CalendarBlock["kind"], string> = {
  session: "Session",
  "off-week": "Off-week",
  "three-parter": "Three-parter",
};

function blockMark(block: CalendarBlock, focus: SessionFocus | null): string | null {
  if (!focus) return null;
  if (focus.block.start !== block.start || focus.block.end !== block.end || focus.block.kind !== block.kind) return null;
  return focus.when === "now" ? "Now" : "Next";
}

function BlockList({
  blocks,
  focus,
  adventureTitle,
}: {
  blocks: CalendarBlock[];
  focus: SessionFocus | null;
  adventureTitle: string | null;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {blocks.map((block) => {
        const mark = blockMark(block, focus);
        return (
          <li
            key={`${block.start}-${block.kind}-${block.sessionNumber ?? "gap"}`}
            className={mark ? "border border-bronze p-2" : "border border-steel p-2"}
          >
            <p>
              {adventureTitle ? `${adventureTitle} · ` : ""}
              {KIND_LABEL[block.kind]}
              {block.sessionNumber != null ? ` ${block.sessionNumber}` : ""}
              {mark ? ` · ${mark}` : ""} · {formatMuster(block.start)} to {formatMuster(block.end)}
            </p>
            {block.markers.length > 0 ? <p className="text-mute">{block.markers.join(" · ")}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

export default async function SchedulePage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const windows =
    supabase && viewer.userId
      ? (await supabase.from("cohort_sessions").select("session_number, start_date, end_date").order("session_number")).data
      : [];
  const showNames = Boolean(viewer.userId);
  const hall = supabase ? await loadSaturdayHall(supabase, showNames) : hallForApp([], showNames);
  const yourKey = tableKey(viewer.intake?.timeslotId ?? "", viewer.intake?.tableStartsOn ?? "") ?? "";
  const yours = hall.find((table) => table.key === yourKey) ?? null;
  const people =
    supabase && viewer.guildId && isStaff(viewer.role)
      ? (await supabase.from("characters").select("id, name, user_id, class, level").eq("guild_id", viewer.guildId).is("archived_at", null)).data
      : [];
  const accounts =
    supabase && viewer.role === "dm"
      ? (await supabase.from("profiles").select("id, display_name").order("display_name")).data
      : [];
  const classes =
    supabase && viewer.role === "dm"
      ? (await supabase.from("induction_classes").select("id, name, enabled").order("name")).data
      : [];
  const tables =
    supabase && viewer.guildId
      ? (
          await supabase
            .from("sessions")
            .select("id, title, session_date, off_week, cohort_session_number, notes, squad_id, adventures(title)")
            .eq("guild_id", viewer.guildId)
            .order("session_date", { ascending: true })
        ).data
      : [];
  const adventureRows =
    supabase && viewer.guildId
      ? (await supabase.from("adventures").select("number, title, start_date, status").eq("guild_id", viewer.guildId)).data
      : [];
  const events =
    supabase && viewer.guildId
      ? (
          await supabase
            .from("calendar_events")
            .select("id, title, description, type, start_time")
            .eq("guild_id", viewer.guildId)
            .order("start_time", { ascending: true })
        ).data
      : [];
  const squads =
    supabase && viewer.guildId && isStaff(viewer.role)
      ? (await supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId)).data
      : [];

  const published: CohortSession[] = (windows ?? []).map((row) => ({
    number: row.session_number,
    start: parseDate(String(row.start_date)),
    end: parseDate(String(row.end_date)),
  }));
  const live =
    viewer.userId && viewer.config
      ? calendarBlocks({
          anchor: parseDate(viewer.config.cohort_start),
          throughWeek: Math.max(viewer.config.level_three_week ?? 32, viewer.config.adventure_weeks ?? 16),
          sessionLengthDays: viewer.config.session_length_days,
          schedule: published,
          inductionWeek: viewer.config.induction_week,
          levelTwoWeek: viewer.config.level_two_week ?? 16,
          levelThreeWeek: viewer.config.level_three_week ?? 32,
        })
      : [];
  const today = viewer.today ?? formatDate(calendarDate(new Date(), COMPANY_ZONE));
  const focus = nextSessionBlock(live, today);
  const postedRows = (tables ?? []).map((session) => ({
    ...session,
    adventureTitle: embeddedTitle(session.adventures as { title?: string | null } | { title?: string | null }[] | null),
  }));
  const posted = nextPostedSession(postedRows, today, viewer.character?.squad_id ?? null);
  // Signed-out visitors skip the sessions query above.
  // The Saturday hall on this page is the posted list. Use its next start.
  const guestStart = viewer.userId
    ? null
    : nextHallSessionDate(
        hall.map((table) => table.startsOn),
        today,
      );
  const cohort = cohortAdventure(adventureRows ?? [], viewer.config?.cohort_start ?? null);
  const capNotice = weeklyCapNotice(Boolean(viewer.userId));
  return (
    <Page tour="schedule" title="Schedule" lede="Sessions are every other Saturday. An off-week still lets you record work.">
      {setup ? <Notice>{setup}</Notice> : null}
      <Panel title="Next session">
        <p>
          {nextSessionCopy(
            posted
              ? postedSessionLine({
                  title: posted.title,
                  adventureTitle: posted.adventureTitle,
                  sessionDate: posted.session_date,
                })
              : guestStart
                ? hallSessionLine(guestStart)
                : null,
          )}
        </p>
        {!viewer.userId ? <SignInPrompt /> : null}
        <p>{viewer.config?.location_address ?? "1539 E Piper St, Idaho Falls, ID 83401"}</p>
      </Panel>
      <Panel wide>
        <SaturdayHall tables={hall} mode="view" yourKey={yourKey} />
        {yours ? (
          <p>
            {yourTableLine(yours.label)}
            {yours.squadLine ? ` ${yours.squadLine}` : ""}
          </p>
        ) : null}
        {viewer.userId && !yours ? (
          <p>
            <Link href="/intake">{SATURDAY_TABLE_COPY.heading}</Link>
          </p>
        ) : null}
        {isStaff(viewer.role) ? (
          <ResultForm action={setSquadTable} submit={SATURDAY_TABLE_COPY.staffSave}>
            <p className="text-mute">{SATURDAY_TABLE_COPY.staffPlace}</p>
            <select name="squad_id" required defaultValue="">
              <option value="" disabled>
                {SATURDAY_TABLE_COPY.staffSquad}
              </option>
              {(squads ?? []).map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name.trim() || SATURDAY_TABLE_COPY.squadForming}
                </option>
              ))}
            </select>
            <select name="timeslot" defaultValue="morning">
              <option value="">{SATURDAY_TABLE_COPY.staffClear}</option>
              <option value="morning">{SATURDAY_TABLE_COPY.timeHead.morning}</option>
              <option value="afternoon">{SATURDAY_TABLE_COPY.timeHead.afternoon}</option>
              <option value="evening">{SATURDAY_TABLE_COPY.timeHead.evening}</option>
            </select>
            <select name="starts_on" defaultValue="2027-01-02">
              <option value="">{SATURDAY_TABLE_COPY.staffClear}</option>
              <option value="2027-01-02">{SATURDAY_TABLE_COPY.dateHead["2027-01-02"]}</option>
              <option value="2027-01-09">{SATURDAY_TABLE_COPY.dateHead["2027-01-09"]}</option>
            </select>
          </ResultForm>
        ) : null}
      </Panel>
      <Panel title="Company calendar">
        <p className="text-mute">A longer row is a three-parter: one session. A gap is an off-week. You can still record work.</p>
        {viewer.userId && viewer.config ? (
          <>
            {isStaff(viewer.role) ? (
              <>
                <p className="text-mute">
                  {cohort
                    ? cohortBeginsLine(cohort.title, cohort.start)
                    : `Begins ${formatMuster(viewer.config.cohort_start)}`}
                  . Induction week {viewer.config.induction_week}. Level 2 week {viewer.config.level_two_week ?? 16}. Level 3
                  week {viewer.config.level_three_week ?? 32}. This list is the award calendar. It is not the posted episode.
                </p>
                {(windows ?? []).length === 0 ? (
                  <p className="text-mute">No published windows. The 14-day cadence is the fallback.</p>
                ) : null}
              </>
            ) : (
              <p className="text-mute">
                {cohort
                  ? `${cohortBeginsLine(cohort.title, cohort.start)}.`
                  : `Begins ${formatMuster(viewer.config.cohort_start)}.`}{" "}
                {PLAYER_SCHEDULE_NOTE}
              </p>
            )}
            <BlockList blocks={live} focus={posted ? null : focus} adventureTitle={cohort?.title ?? null} />
          </>
        ) : viewer.userId ? (
          <p className="text-mute">The schedule is not set yet.</p>
        ) : (
          <SignInPrompt label="Sign in to see the calendar" />
        )}
      </Panel>
      <Panel title="Each week">
        {capNotice ? <p>{capNotice}</p> : null}
        <p className="text-mute">{SCHEDULE_PRICE_COPY}</p>
      </Panel>
      <Panel title="Table sessions">
        {(tables ?? []).length === 0 ? <p className="text-mute">No table sessions yet.</p> : null}
        {postedRows.map((session) => (
          <article key={session.id}>
            <p>
              {postedSessionLine({
                title: session.title,
                adventureTitle: session.adventureTitle,
                sessionDate: session.session_date,
              })}
              {session.off_week ? " · Off-week" : ""}
              {session.cohort_session_number != null ? ` · Window ${session.cohort_session_number}` : ""}
            </p>
            {session.notes ? <p className="text-mute">{session.notes}</p> : null}
            {viewer.character && attendanceOpen(session.session_date, today) ? (
              <ResultForm action={markAttendance} submit="I'm here">
                <input type="hidden" name="session_id" value={session.id} />
              </ResultForm>
            ) : null}
          </article>
        ))}
        <p className="text-sm text-mute">
          I&apos;m here is for that episode&apos;s day. Tap when you sit down. Your coach confirms. The Friday check-in stays due Friday at 11:59 PM, including a week
          with no session.
        </p>
        {isStaff(viewer.role) ? (
          <ResultForm action={createSession} submit="Save session">
            <input name="title" required placeholder="Title" />
            <input type="date" name="session_date" required />
            <select name="squad_id" defaultValue="">
              <option value="">Whole company</option>
              {(squads ?? []).map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name}
                </option>
              ))}
            </select>
            <textarea name="notes" placeholder="Note the table can read" />
          </ResultForm>
        ) : null}
      </Panel>
      <Panel title="Other marks">
        {(events ?? []).length === 0 ? <p className="text-mute">Nothing else marked.</p> : null}
        {(events ?? []).map((event) => (
          <p key={event.id}>
            {event.type} · {event.title}
            {event.start_time ? ` · ${String(event.start_time).slice(0, 10)}` : ""}
          </p>
        ))}
        {isStaff(viewer.role) ? (
          <ResultForm action={saveCalendarEvent} submit="Add mark">
            <input name="title" required placeholder="Title" />
            <select name="type" defaultValue="training">
              <option value="session">Session</option>
              <option value="training">Training</option>
              <option value="meeting">Meeting</option>
              <option value="milestone">Milestone</option>
            </select>
            <input type="date" name="start" required />
            <textarea name="description" placeholder="Description" />
          </ResultForm>
        ) : null}
      </Panel>
      <Panel title="Buff menu">
        <ul>
          <li>Heroic inspiration · one use</li>
          <li>+2 damage on one attack · one use</li>
          <li>Advantage on one check · one session</li>
        </ul>
        <p className="text-mute">The DM awards these. They do not change the Build.</p>
      </Panel>
      {isStaff(viewer.role) ? (
        <Panel title="Staff">
          <p>The Build stops at {viewer.config?.point_buy_budget ?? 27}.</p>
          <ResultForm action={setCohortStart} submit="Set cohort start" confirmStep>
            <label>
              Cohort start
              <input type="date" name="start" required />
            </label>
          </ResultForm>
          <ResultForm action={setCohortSession} submit="Save window" confirmStep>
            <label>
              Session number
              <input name="number" required inputMode="numeric" aria-label="Session number" />
            </label>
            <label>
              Window start
              <input type="date" name="start" required />
            </label>
            <label>
              Window end
              <input type="date" name="end" required />
            </label>
          </ResultForm>
          <ResultForm action={clearSessions} submit="Clear windows" secondary confirmStep />
          <ResultForm action={awardBuff} submit="Award buff">
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <select name="buff_id" defaultValue="heroic_inspiration">
              <option value="heroic_inspiration">Heroic inspiration</option>
              <option value="damage_plus_two">+2 damage on one attack</option>
              <option value="advantage_one_check">Advantage on one check</option>
            </select>
            <select name="session_id" defaultValue="">
              <option value="">No session</option>
              {(tables ?? []).map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                  {session.session_date ? ` · ${String(session.session_date).slice(0, 10)}` : ""}
                </option>
              ))}
            </select>
            <textarea name="note" placeholder="Note" />
          </ResultForm>
          <p className="text-sm text-mute">A buff expires after one use or at the end of the session. It does not raise an ability.</p>
        </Panel>
      ) : null}
      {viewer.role === "dm" ? (
        <Panel title="Induction and roles">
          <ResultForm action={induct} submit="Record induction">
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <select name="class_name" defaultValue="">
              <option value="">No class yet</option>
              {(classes ?? [])
                .filter((row) => row.enabled)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </select>
          </ResultForm>
          <p className="text-sm text-mute">
            Induction opens at week {viewer.config?.induction_week ?? 6}. A class that is not enabled is refused.
          </p>
          <ResultForm action={setLevel} submit="Set level">
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <input name="level" required inputMode="numeric" placeholder="Level" />
          </ResultForm>
          <p className="text-sm text-mute">A level change is written down. It does not move the Build.</p>
          <ResultForm action={setSubclass} submit="Save subclass">
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <label>
              Subclass name
              <input name="subclass_name" />
            </label>
            <label>
              Features
              <textarea name="subclass_features" />
            </label>
            <label>
              Spells
              <textarea name="subclass_spells" />
            </label>
          </ResultForm>
          <p className="text-sm text-mute">Write the name and what it does. Leave it blank until you decide. Homebrew names are allowed. Do not paste book text.</p>
          <ResultForm action={setAppRole} submit="Set role">
            <select name="user_id" required defaultValue="">
              <option value="" disabled>
                Account
              </option>
              {(accounts ?? []).map((account) => (
                <option key={account.id} value={account.id}>
                  {account.display_name?.trim() || "Account"}
                </option>
              ))}
            </select>
            <select name="role" defaultValue="player">
              <option value="player">Player</option>
              <option value="dm">DM</option>
              <option value="admin">Admin</option>
              <option value="curator">Curator</option>
            </select>
          </ResultForm>
        </Panel>
      ) : null}
      {isStaff(viewer.role) ? (
        <Panel title="Milestones">
          <p className="text-mute">
            Level {viewer.config?.level_after_adventure_1 ?? 2} opens at week {viewer.config?.level_two_week ?? 16}. Level{" "}
            {viewer.config?.level_after_adventure_2 ?? 3} opens at week {viewer.config?.level_three_week ?? 32}. Staff
            record one step at a time. Nothing levels by itself, and a milestone does not lower a level.
          </p>
          <ResultForm action={advanceMilestone} submit="Record milestone">
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </ResultForm>
        </Panel>
      ) : null}
    </Page>
  );
}
