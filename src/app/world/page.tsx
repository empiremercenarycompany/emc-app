import Link from "next/link";
import { AnnouncementEditor, AnnouncementForm } from "@/components/announcement-form";
import { WorldMap } from "@/components/world-map";
import { WorldNav } from "@/components/world-nav";
import { Page, Panel } from "@/components/ui";
import { postAnnouncement } from "@/lib/actions/staff";
import {
  CITY_LAYOUT_HEADING,
  CITY_LAYOUT_LEAD,
  CITY_LAYOUT_LINES,
  CITY_SCALE,
  RING_CHART_STATUS,
  RING_LAYOUT_HEADING,
  RING_LAYOUT_LEAD,
  RING_LAYOUT_LINES,
  WORLD_WHERE_WE_ARE,
} from "@/content/world-bleakspire";
import { loadViewer } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { isStaff } from "@/lib/types";

export default async function WorldPage() {
  const viewer = await loadViewer();
  const supabase = await createClient();
  const [squads, announcementsResult] = await Promise.all([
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
          .limit(8)
      : Promise.resolve({ data: [] }),
  ]);
  const announcements = announcementsResult.data ?? [];

  return (
    <Page inWorld title="Bleakspire" lede="Charts, layout, and Company notices." leading={<WorldNav />}>
      <Panel title="Where we are" wide>
        <p>{WORLD_WHERE_WE_ARE}</p>
      </Panel>
      <WorldMap />
      <Panel title={CITY_LAYOUT_HEADING} paper wide>
        <p>{CITY_LAYOUT_LEAD}</p>
        <ul>
          {CITY_LAYOUT_LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-mute">{CITY_SCALE}</p>
      </Panel>
      <Panel title={RING_LAYOUT_HEADING} paper wide>
        <p>{RING_LAYOUT_LEAD}</p>
        <ul>
          {RING_LAYOUT_LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-mute">{RING_CHART_STATUS}</p>
      </Panel>
      <Panel title="Notices" paper wide>
        <p>
          <Link href="/documents">Notices</Link>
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
    </Page>
  );
}
