import Link from "next/link";
import { AnnouncementEditor, AnnouncementForm } from "@/components/announcement-form";
import { EmptyState } from "@/components/empty-state";
import { Term } from "@/components/term";
import { Notice, Page, Panel } from "@/components/ui";
import { postAnnouncement } from "@/lib/actions/staff";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { cohortAdventure, cohortBeginsLine, embeddedTitle, postedSessionLine } from "@/lib/rules/adventures";
import { COMPANY_ZONE, calendarDate, currentWeekStart, formatDate } from "@/lib/rules/dates";
import { nextPostedSession } from "@/lib/rules/table-sessions";
import { displaySlot, TIMESLOT_FALLBACK } from "@/lib/rules/intake";
import {
  constitutionGoalCurrent,
  constitutionGoalOption,
  constitutionStatusLine,
  CON_GOAL_SCORE_MIN_DEFAULT,
} from "@/lib/rules/constitution-goal";
import { showsLevelFourProgress, levelFourProgress, LEVEL_FOUR_STEPS_DEFAULT } from "@/lib/rules/level-four";
import { FirstWeekCard } from "@/components/first-week-card";
import { Portrait } from "@/components/portrait";
import { signedPortraitMap, signedPortraitUrl } from "@/lib/portraits";
import { recruitName } from "@/lib/recruit-name";
import { isStaff } from "@/lib/types";
import { SirathNewRows } from "@/components/sirath/new-rows";
import { SirathProto } from "@/components/sirath/proto";
import { sirathDevChrome } from "@/lib/sirath/fixture";
import { loadSirathView } from "@/lib/sirath/load";
import { loadSirathSource } from "@/lib/sirath/source";
import {
  GAZETTE_FIRST_ISSUE_NOTICE,
  GAZETTE_FRAMING,
  GAZETTE_NAME,
  formatGazetteDate,
  gazetteIssuePath,
  getLatestPublishedIssue,
  getUpcomingIssue,
} from "@/lib/gazette/issues";

export default async function BarracksPage({
  searchParams,
}: {
  searchParams?: Promise<{ as?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const viewer = await loadViewer();
  const sirathPeople = sirathDevChrome()
    ? loadSirathSource().characters.map((person) => ({ id: person.id, label: person.label }))
    : [];
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const weekStart = currentWeekStart(viewer.today);
  const [
    sirath,
    squads,
    announcementsResult,
    missions,
    checkinResult,
    mates,
    slotRows,
    workThisWeekResult,
    statGoals,
    sealedSince,
    conWeekResult,
    tableRows,
    adventureRows,
  ] = await Promise.all([
    loadSirathView(params.as ?? null, params.as ? null : viewer.character?.id ?? null),
    supabase && viewer.guildId && isStaff(viewer.role)
      ? supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId).then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.guildId
      ? supabase
          .from("announcements")
          .select("id, title, body, pinned, squad_id, squads(name)")
          .eq("guild_id", viewer.guildId)
          .order("pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] }),
    supabase && viewer.guildId
      ? supabase
          .from("missions")
          .select("id, title, description, type, status")
          .eq("guild_id", viewer.guildId)
          .eq("status", "active")
          .limit(8)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("weekly_checkins")
          .select("week_start, workouts, wis, int_mark, cha")
          .eq("character_id", viewer.character.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewer.character?.squad_id
      ? supabase
          .from("characters")
          .select("id, name, portrait_url")
          .eq("squad_id", viewer.character.squad_id)
          .is("archived_at", null)
          .order("name")
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase
      ? supabase.from("session_timeslots").select("label").order("start_time").then((result) => result.data)
      : Promise.resolve(null),
    supabase && viewer.character
      ? supabase
          .from("workout_logs")
          .select("id", { count: "exact", head: true })
          .eq("character_id", viewer.character.id)
          .gte("date", weekStart)
      : Promise.resolve({ count: 0 }),
    supabase && viewer.character
      ? supabase
          .from("goals")
          .select("id, title, category, is_long_term, parent_id, completed_at, is_active")
          .eq("character_id", viewer.character.id)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character && viewer.lastSeenAt
      ? supabase
          .from("attribute_point_ledger")
          .select("points_awarded, sealed_at")
          .eq("character_id", viewer.character.id)
          .gt("sealed_at", viewer.lastSeenAt)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character?.constitution_goal_id
      ? supabase
          .from("constitution_goal_weeks")
          .select("week_start, option_id")
          .eq("character_id", viewer.character.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewer.guildId
      ? supabase
          .from("sessions")
          .select("session_date, squad_id, off_week, title, adventures(title)")
          .eq("guild_id", viewer.guildId)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.guildId
      ? supabase
          .from("adventures")
          .select("number, title, start_date, status")
          .eq("guild_id", viewer.guildId)
          .then((result) => result.data)
      : Promise.resolve([]),
  ]);
  const announcements = announcementsResult.data ?? [];
  const challenge = (missions ?? []).find((mission) => mission.type === "barracks") ?? (missions ?? [])[0] ?? null;
  const checkin = checkinResult.data;
  const times =
    slotRows && slotRows.length > 0
      ? slotRows.map((slot) => displaySlot(String(slot.label))).join(" · ")
      : TIMESLOT_FALLBACK.map((slot) => displaySlot(slot.label)).join(" · ");
  const welcome = recruitName({
    characterName: viewer.character?.name,
    displayName: viewer.displayName,
    email: viewer.email,
  });
  const workThisWeek = workThisWeekResult.count;
  const createdOn = String((viewer.character as { created_at?: string } | null)?.created_at ?? viewer.today ?? "").slice(0, 10);
  const cohortStart = viewer.config?.cohort_start ?? "2027-01-02";
  const goalSet = (statGoals ?? []).some((goal) => !goal.parent_id);
  const sealedGrowth = (sealedSince ?? []).reduce((sum, row) => sum + Number(row.points_awarded), 0);
  const conWeek = conWeekResult.data;
  const conOption = constitutionGoalOption(viewer.character?.constitution_goal_id);
  const conCurrent = constitutionGoalCurrent({
    choiceId: viewer.character?.constitution_goal_id ?? null,
    markedWeek: conWeek && conWeek.option_id === viewer.character?.constitution_goal_id ? conWeek.week_start : null,
    weekStart,
  });
  const levelFour =
    viewer.character && showsLevelFourProgress(viewer.character.level)
      ? levelFourProgress(
          (statGoals ?? []).filter((goal) => goal.parent_id && goal.completed_at).length,
          viewer.config?.level_four_steps_required ?? LEVEL_FOUR_STEPS_DEFAULT,
        )
      : null;
  const companyDay = viewer.today ?? formatDate(calendarDate(new Date(), COMPANY_ZONE));
  const posted = nextPostedSession(
    (tableRows ?? []).map((row) => ({
      ...row,
      adventureTitle: embeddedTitle(row.adventures as { title?: string | null } | { title?: string | null }[] | null),
    })),
    companyDay,
    viewer.character?.squad_id ?? null,
  );
  const cohort = cohortAdventure(adventureRows ?? [], viewer.config?.cohort_start ?? null);
  const postedLine = posted
    ? postedSessionLine({
        title: posted.title,
        adventureTitle: posted.adventureTitle,
        sessionDate: posted.session_date,
      })
    : null;
  const nextStep = (statGoals ?? []).find((goal) => goal.parent_id && !goal.completed_at)?.title ?? null;
  const scoreMin = viewer.config?.con_goal_score_min ?? CON_GOAL_SCORE_MIN_DEFAULT;
  const gazetteLatest = getLatestPublishedIssue();
  const gazetteUpcoming = getUpcomingIssue();
  const conStatus =
    viewer.character && conOption
      ? constitutionStatusLine({
          condition: conOption.condition,
          score: viewer.character.constitution,
          unspent: viewer.character.constitution_points,
          scoreMin,
          current: conCurrent,
          chosen: true,
        })
      : null;

  const [ownPortrait, squadPortraits] = await Promise.all([
    supabase && viewer.character ? signedPortraitUrl(supabase, viewer.character.portrait_url) : Promise.resolve(null),
    supabase && viewer.character
      ? signedPortraitMap(
          supabase,
          (mates ?? []).map((mate) => ({ id: mate.id, path: mate.portrait_url })),
        )
      : Promise.resolve(new Map<string, string>()),
  ]);

  return (
    <>
    {sirathPeople.length && params.as ? <SirathProto as={params.as} path="/" people={sirathPeople} /> : null}
    <Page mark={false}>
      <SirathNewRows view={sirath} as={params.as} />
      <header className="hero-band span-all" data-tour="barracks">
        <p className="eyebrow hero-kicker">{viewer.firstVisit ? "Welcome" : "Welcome back"}</p>
        {viewer.character ? (
          <div className="hero-portrait">
            <Portrait src={ownPortrait} />
          </div>
        ) : null}
        <h1 className="recruit-name">{welcome}</h1>
        <p>
          {postedLine ? (
            <>
              Next <Term id="company-muster">muster</Term>: {postedLine}
            </>
          ) : cohort ? (
            cohortBeginsLine(cohort.title, cohort.start)
          ) : (
            <>
              Next <Term id="company-muster">muster</Term> will be posted here.
            </>
          )}
        </p>
        <p className="text-mute">Times {times}.</p>
      </header>
      <p className="span-all">A squad, a story, and a reason to keep showing up.</p>
      {setup ? (
        <div className="span-all">
          <Notice>{setup}</Notice>
        </div>
      ) : null}
      {viewer.beginner ? (
        <div className="span-all">
          <Notice>New here? Dotted words open a plain meaning. File the Friday check-in, record the work you did, and your coach handles the numbers.</Notice>
        </div>
      ) : null}
      {sealedGrowth > 0 ? (
        <Panel title="Your coach sealed your Growth" wide>
          <p>Your coach sealed {sealedGrowth} Growth from last week. Place it on your character.</p>
          <Link className="button primary" href="/character">
            Place it
          </Link>
        </Panel>
      ) : null}
      {viewer.character && !goalSet ? (
        <Panel title="Set your first goal" wide>
          <p>
            {viewer.intake?.goals?.[0]
              ? `You told us: ${viewer.intake.goals[0]}. Make it your first goal?`
              : "Every player keeps at least one goal."}
          </p>
          <Link className="button primary" href="/goals/first">
            Set your first goal
          </Link>
        </Panel>
      ) : null}
      {viewer.character && viewer.today ? (
        <FirstWeekCard
          today={viewer.today}
          createdOn={createdOn || viewer.today}
          cohortStart={cohortStart}
          goalSet={goalSet}
          workLogged={(workThisWeek ?? 0) > 0}
          checkinFiled={Boolean(checkin)}
          needsExperience={!viewer.intake}
        />
      ) : null}
      {!viewer.character && isStaff(viewer.role) ? (
        <Panel title="Staff" wide>
          <p>The table, sign-ups, and the schedule are the staff pages.</p>
          <Link className="button primary" href="/dm">
            Open the table
          </Link>
        </Panel>
      ) : !viewer.character ? (
        <Panel title="Start here" wide>
          <p>You start as a commoner, grow by training, and choose a class at the week 6 ceremony.</p>
          <ol className="list-decimal pl-5">
            <li>{viewer.userId ? "Recruitment Papers" : "Sign in"}</li>
            <li>Pick your Saturday table and rate</li>
            <li>Pay in the app</li>
            <li>Staff confirm your Saturday time within 2 days</li>
          </ol>
        </Panel>
      ) : (
        <Panel wide>
          <h2 className="text-center">This week</h2>
          <ul>
            <li>Goals set{goalSet ? "" : ": not yet"}</li>
            <li>Work logged{(workThisWeek ?? 0) > 0 ? "" : ": not yet"}</li>
            <li>Check-in{checkin ? "" : ": not yet"}</li>
          </ul>
          <Link
            className="button primary"
            href={!goalSet ? "/goals/first" : (workThisWeek ?? 0) === 0 ? "/work" : "/check-in"}
          >
            {!goalSet ? "Set your first goal" : (workThisWeek ?? 0) === 0 ? "Log something you did" : "File your Friday check-in"}
          </Link>
          <Link className="button secondary log-entry" href="/work">
            What do you want to log?
          </Link>
          {!viewer.intake ? (
            <p className="text-center">
              <Link href="/intake">Tell us about you</Link> when you have a minute.
            </p>
          ) : null}
          <p className="text-center text-mute">
            Due Friday, 11:59 PM. Your <Term id="clearance">Clearance</Term> is on this weekly check-in, separate from{" "}
            <Term id="company-muster">muster</Term>.
          </p>
        </Panel>
      )}
      {!viewer.character && !isStaff(viewer.role) ? (
        viewer.userId ? (
          <Link className="button primary span-all" href="/character/new">
            Fill Out Recruitment Papers
          </Link>
        ) : (
          <Link className="button primary span-all" href="/sign-in">
            Join the Company
          </Link>
        )
      ) : null}
      <Panel title="Goals" wide>
        <p>Goals are the work of the Company. Each one feeds a score, and the story follows what you keep.</p>
        <ul>
          <li>
            <Term id="con">Constitution</Term> · {conOption ? conOption.label : "sleep, meal prep, or cardio"}
            {conStatus ? ` · ${conStatus}` : ""}
          </li>
          <li>
            Intelligence ·{" "}
            {(statGoals ?? []).find((goal) => goal.category === "intelligence" && goal.is_active && !goal.parent_id)?.title ??
              "a mental goal"}
          </li>
          <li>
            Wisdom ·{" "}
            {(statGoals ?? []).find((goal) => goal.category === "wisdom" && goal.is_active && !goal.parent_id)?.title ??
              "a mental goal"}
          </li>
        </ul>
        {levelFour ? (
          <p>
            Level 4: {levelFour.label}
            {nextStep ? ` · Next: ${nextStep}` : ""}
          </p>
        ) : null}
        <p className="text-mute">Strength and Dexterity are built by workouts. Charisma is built by social goals.</p>
        <Link className="button primary" href="/goals">
          Open goals
        </Link>
      </Panel>
      {viewer.character ? (
        <Panel>
          <h2>Your squad</h2>
          {(mates ?? []).length === 0 ? (
            <EmptyState
              title="No squad yet"
              action={
                <Link className="button" href="/squad">
                  Open squad
                </Link>
              }
            >
              <p>Portraits land here when a squad is assigned.</p>
            </EmptyState>
          ) : (
            <ul className="squad-row">
              {(mates ?? []).map((mate) => (
                <li key={mate.id} className="squad-avatar" title={mate.name}>
                  <Portrait src={squadPortraits.get(mate.id) ?? null} />
                  <span className="sr-only">{mate.name}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}
      <Panel title={GAZETTE_NAME} paper wide>
        <p>{GAZETTE_FRAMING}.</p>
        {gazetteLatest ? (
          <>
            <p className="eyebrow">Latest Sunday issue</p>
            <h2>{gazetteLatest.title}</h2>
            <p className="text-mute">{formatGazetteDate(gazetteLatest.publishedDate)}</p>
            <Link className="button" href={gazetteIssuePath(gazetteLatest)}>
              Read Issue {gazetteLatest.issueNumber}
            </Link>
          </>
        ) : (
          <p>{GAZETTE_FIRST_ISSUE_NOTICE}.</p>
        )}
        {gazetteLatest && gazetteUpcoming ? (
          <p className="text-mute">
            Next issue: Issue {gazetteUpcoming.issueNumber}, {formatGazetteDate(gazetteUpcoming.publishedDate)}.
          </p>
        ) : null}
        <Link className="button" href="/gazette">
          Open the Gazette
        </Link>
      </Panel>
      <Panel title="From the Company" paper wide>
        <p>
          <Link href="/documents">Signed notice</Link>
        </p>
        {announcements.length === 0 ? <p className="text-mute">Nothing posted.</p> : null}
        {announcements.map((item) => {
          const squad = Array.isArray(item.squads) ? item.squads[0] : item.squads;
          return (
            <article key={item.id}>
              {item.pinned ? <p className="eyebrow">Pinned notice</p> : null}
              <h2>{item.title}</h2>
              <p className="text-mute">{squad ? squad.name : "Company"}</p>
              <p>{item.body}</p>
              {isStaff(viewer.role) ? (
                <AnnouncementEditor
                  item={{
                    id: item.id,
                    title: item.title,
                    body: item.body,
                    squadId: item.squad_id,
                    pinned: item.pinned,
                  }}
                  squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
                />
              ) : null}
            </article>
          );
        })}
        {isStaff(viewer.role) ? (
          <AnnouncementForm squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))} action={postAnnouncement} />
        ) : null}
      </Panel>
      <Panel title="Challenge" wide>
        {challenge ? (
          <>
            <p className="eyebrow">{challenge.type}</p>
            <h2>{challenge.title}</h2>
            {challenge.description ? <p>{challenge.description}</p> : null}
            <Link className="button" href="/missions">
              Open missions
            </Link>
          </>
        ) : (
          <EmptyState
            title="No challenge is posted"
            action={
              <Link className="button" href="/missions">
                Open missions
              </Link>
            }
          >
            <p>Active missions stay on the Missions board.</p>
          </EmptyState>
        )}
      </Panel>
    </Page>
    </>
  );
}
