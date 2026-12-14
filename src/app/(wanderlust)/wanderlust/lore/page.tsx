import type { Metadata } from "next";
import { Notice, Page, Panel } from "@/components/ui";
import { LoreSectionList } from "@/app/(wanderlust)/wanderlust/lore/views";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadPlayerLore } from "@/lib/wanderlust/lore-load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "Lore · Wanderlust" } };

export default async function WanderlustLorePage() {
  const lore = await loadPlayerLore();
  return (
    <Page title={WANDERLUST_COPY.loreTitle} lede={WANDERLUST_COPY.loreLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      <Panel title={WANDERLUST_COPY.loreTitle}>
        {lore.status === "empty" ? <p>{WANDERLUST_COPY.loreEmpty}</p> : null}
        {lore.status === "unreadable" ? <p>{WANDERLUST_COPY.loreUnreadable}</p> : null}
        {lore.status === "ready" && lore.sections.length === 0 ? <p>{WANDERLUST_COPY.loreEmpty}</p> : null}
        {lore.status === "ready" && lore.sections.length > 0 ? (
          <LoreSectionList sections={lore.sections} articles={lore.articles} />
        ) : null}
      </Panel>
    </Page>
  );
}
