import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Term } from "@/components/term";
import { Notice, Page, Panel } from "@/components/ui";
import { roleMayOpen } from "@/lib/access";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { cohortAdventure, cohortBeginsLine, embeddedTitle, postedSessionLine } from "@/lib/rules/adventures";
import { COMPANY_ZONE, calendarDate, currentWeekStart, formatDate } from "@/lib/rules/dates";
import { nextPostedSession } from "@/lib/rules/table-sessions";
import { displaySlot, TIMESLOT_FALLBACK } from "@/lib/rules/intake";
import { firstWeekVisible, missedLastWeek, playerCohortStart } from "@/lib/rules/first-week";
import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";
import { FirstWeekCard } from "@/components/first-week-card";
import { SaturdayCard } from "@/components/saturday-card";
import { Portrait } from "@/components/portrait";
import { signedPortraitMap, signedPortraitUrl } from "@/lib/portraits";
import { recruitName } from "@/lib/recruit-name";
import { isStaff } from "@/lib/types";
import { SirathNewRows } from "@/components/sirath/new-rows";
import { SirathProto } from "@/components/sirath/proto";
import { sirathDevChrome } from "@/lib/sirath/fixture";
import { loadSirathView } from "@/lib/sirath/load";
import { loadSirathSource } from "@/lib/sirath/source";
import { gazetteIssueLabel, gazetteIssuePath, getLatestPublishedIssue } from "@/lib/gazette/issues";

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
    checkinResult,
    mates,
    slotRows,
    workThisWeekResult,
    lastLogResult,
    squadRow,
    statGoals,
    sealedSince,
    tableRows,
    adventureRows,
  ] = await Promise.all([
    loadSirathView(params.as ?? null, params.as ? null : viewer.character?.id ?? null),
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
          .from("workout_logs")
          .select("date")
          .eq("character_id", viewer.character.id)
          .lt("date", weekStart)
          .order("date", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewer.character?.squad_id
      ? supabase
          .from("squads")
          .select("id, name, timeslot_id, starts_on")
          .eq("id", viewer.character.squad_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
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
    supabase && viewer.guildId
      ? supabase
          .from("sessions")
          .select("id, session_date, squad_id, off_week, title, adventures(title)")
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
  const assignedSquad = squadRow.data;
  const cohortStart = playerCohortStart({
    tableStartsOn: viewer.intake?.tableStartsOn ?? null,
    squadStartsOn: assignedSquad?.starts_on ? String(assignedSquad.starts_on).slice(0, 10) : null,
    companyStart: viewer.config?.cohort_start ?? "2027-01-02",
  });
  const lastLogDate = lastLogResult.data?.date ? String(lastLogResult.data.date).slice(0, 10) : null;
  const goalSet = (statGoals ?? []).some((goal) => !goal.parent_id);
  const sealedGrowth = (sealedSince ?? []).reduce((sum, row) => sum + Number(row.points_awarded), 0);
  const companyDay = viewer.today ?? formatDate(calendarDate(new Date(), COMPANY_ZONE));
  const posted = nextPostedSession(
    (tableRows ?? []).map((row) => ({
      ...row,
      adventureTitle: embeddedTitle(row.adventures as { title?: string | null } | { title?: string | null }[] | null),
    })),
    companyDay,
    viewer.character?.squad_id ?? null,
  );
  const showMissedWeek =
    Boolean(viewer.character && viewer.today) &&
    missedLastWeek({ today: viewer.today ?? "", lastLogDate, weekStart });
  const firstWeekOn =
    Boolean(viewer.character && viewer.today) &&
    firstWeekVisible({
      today: viewer.today ?? "",
      createdOn: createdOn || viewer.today || "",
      cohortStart,
      goalSet,
      workLogged: (workThisWeek ?? 0) > 0,
      checkinFiled: Boolean(checkin),
    });
  const slotId = String(assignedSquad?.timeslot_id ?? "");
  const slotLabel =
    slotId === "morning" || slotId === "afternoon" || slotId === "evening"
      ? SATURDAY_TABLE_COPY.timeHead[slotId]
      : null;
  const saturdaySession = posted && posted.session_date ? posted : null;
  const cohort = cohortAdventure(adventureRows ?? [], viewer.config?.cohort_start ?? null);
  const postedLine = posted
    ? postedSessionLine({
        title: posted.title,
        adventureTitle: posted.adventureTitle,
        sessionDate: posted.session_date,
      })
    : null;
  const gazetteLatest = getLatestPublishedIssue();
  const latestDiscovery = viewer.character
    ? [...(sirath?.entries ?? [])].sort(
        (a, b) => b.learned_rank - a.learned_rank || a.display_name.localeCompare(b.display_name),
      )[0] ?? null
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
      <SirathNewRows view={viewer.userId || params.as ? sirath : null} as={params.as} />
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
      {!viewer.userId ? (
        <p className="span-all text-mute">
          Fitness and D&amp;D together at Empire Strength and Fitness in Idaho Falls. Train during the week, and every other Saturday your squad plays.
        </p>
      ) : null}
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
      {showMissedWeek && !firstWeekOn ? (
        <Panel title="Missed last week?" wide>
          <p>One tap puts you back on the work log. Any workout counts.</p>
          <Link className="button primary" href="/work">
            Log something you did
          </Link>
        </Panel>
      ) : null}
      {viewer.character ? (
        <SaturdayCard
          card={{
            squadName: assignedSquad?.name?.trim() || "No squad yet",
            nextDate: saturdaySession?.session_date ? String(saturdaySession.session_date).slice(0, 10) : assignedSquad?.starts_on ? String(assignedSquad.starts_on).slice(0, 10) : null,
            slotLabel,
            location: viewer.config?.location_address ?? "1539 E Piper St, Idaho Falls, ID 83401",
            mates: (mates ?? []).map((mate) => mate.name),
            sessionId: saturdaySession?.id ? String(saturdaySession.id) : null,
            today: viewer.today,
          }}
        />
      ) : null}
      {!viewer.character && isStaff(viewer.role) ? (
        <Panel title="Staff" wide>
          <p>The table, sign-ups, and the schedule are the staff pages.</p>
          {roleMayOpen(viewer.role, "/dm/live") ? (
            <Link className="button primary" href="/dm/live">
              Run a table
            </Link>
          ) : (
            <Link className="button primary" href="/dm">
              Open the table
            </Link>
          )}
        </Panel>
      ) : !viewer.character ? (
        <Panel title="Start here" wide>
          <p>You start as a commoner, grow by training, and choose a class at the week 6 ceremony.</p>
          <ol className="list-decimal pl-5">
            <li>{viewer.userId ? "Recruitment Papers" : "Sign in"}</li>
            <li>Pick a squad and hold a seat</li>
            <li>Pay. Your seat is locked when payment completes.</li>
            <li>Get your invite to the EMC app</li>
          </ol>
        </Panel>
      ) : (
        <Panel wide>
          <h2 className="text-center">This week</h2>
          {viewer.today && firstWeekOn ? (
            <FirstWeekCard
              today={viewer.today}
              createdOn={createdOn || viewer.today}
              cohortStart={cohortStart}
              goalSet={goalSet}
              workLogged={(workThisWeek ?? 0) > 0}
              checkinFiled={Boolean(checkin)}
              needsExperience={!viewer.intake}
            />
          ) : (
          <ul>
            <li>Goals set{goalSet ? "" : ": not yet"}</li>
            <li>Work logged{(workThisWeek ?? 0) > 0 ? "" : ": not yet"}</li>
            <li>Check-in{checkin ? "" : ": not yet"}</li>
          </ul>
          )}
          <Link
            className="button primary"
            href={!goalSet ? "/goals/first" : (workThisWeek ?? 0) === 0 ? "/work" : "/check-in"}
          >
            {!goalSet ? "Set your first goal" : (workThisWeek ?? 0) === 0 ? "Log a workout" : "Friday check-in"}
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
                <li key={mate.id} className="squad-mate">
                  <span className="squad-avatar">
                    <Portrait src={squadPortraits.get(mate.id) ?? null} />
                  </span>
                  <span className="squad-name">{mate.name}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}
      {viewer.userId ? (
      <Panel title="Latest from Bleakspire" paper wide>
        {latestDiscovery ? (
          <>
            <p className="eyebrow">The Sirath</p>
            <h2>{latestDiscovery.display_name}</h2>
            <p>{latestDiscovery.hearsay}</p>
            <Link className="button" href={`/sirath/${latestDiscovery.id}`}>
              Open in World
            </Link>
          </>
        ) : gazetteLatest ? (
          <>
            <p className="eyebrow">{gazetteIssueLabel(gazetteLatest)}</p>
            <h2>{gazetteLatest.title}</h2>
            <Link className="button" href={gazetteIssuePath(gazetteLatest)}>
              Read {gazetteIssueLabel(gazetteLatest)}
            </Link>
          </>
        ) : (
          <p>World notes land here as the squad learns them.</p>
        )}
        <Link className="button" href="/world">
          Open World
        </Link>
      </Panel>
      ) : null}
    </Page>
    </>
  );
}
