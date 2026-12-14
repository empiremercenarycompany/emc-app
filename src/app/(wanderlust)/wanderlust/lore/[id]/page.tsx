import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Page, Panel } from "@/components/ui";
import { LoreArticleView } from "@/app/(wanderlust)/wanderlust/lore/views";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadPlayerLore } from "@/lib/wanderlust/lore-load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "Lore · Wanderlust" } };

export default async function WanderlustLoreArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lore = await loadPlayerLore();
  const article = lore.status === "ready" ? (lore.articles.find((row) => row.id === id) ?? null) : null;
  const section = article && lore.status === "ready" ? lore.sections.find((row) => row.id === article.sectionId) : null;
  return (
    <Page title={article?.title ?? WANDERLUST_COPY.loreTitle} lede={WANDERLUST_COPY.loreLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      <Panel>
        {lore.status === "empty" ? <p>{WANDERLUST_COPY.loreEmpty}</p> : null}
        {lore.status === "unreadable" ? <p>{WANDERLUST_COPY.loreUnreadable}</p> : null}
        {lore.status === "ready" && !article ? <p>{WANDERLUST_COPY.loreMissing}</p> : null}
        {article && section ? <LoreArticleView article={article} sectionTitle={section.title} /> : null}
        <p>
          <Link href="/wanderlust/lore">{WANDERLUST_COPY.loreBack}</Link>
        </p>
      </Panel>
    </Page>
  );
}
