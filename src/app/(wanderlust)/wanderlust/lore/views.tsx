import Link from "next/link";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import type { PlayerArticle, PlayerSection } from "@/lib/wanderlust/lore";

export function LoreSectionList({
  sections,
  articles,
}: {
  sections: readonly PlayerSection[];
  articles: readonly PlayerArticle[];
}) {
  return (
    <ul className="flex flex-col gap-4">
      {sections.map((section) => {
        const pages = articles.filter((article) => article.sectionId === section.id);
        return (
          <li key={section.id} className="border border-steel p-2">
            <h2>{section.title}</h2>
            <p>{section.summary}</p>
            {pages.length === 0 ? <p className="text-mute">{WANDERLUST_COPY.loreSectionEmpty}</p> : null}
            <ul className="flex flex-col gap-2">
              {pages.map((article) => (
                <li key={article.id}>
                  <Link href={`/wanderlust/lore/${article.id}`}>{article.title}</Link>
                  <p className="text-mute">{article.summary}</p>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

export function LoreArticleView({ article, sectionTitle }: { article: PlayerArticle; sectionTitle: string }) {
  const paragraphs = article.body.split(/\n\n+/).filter((part) => part.trim());
  return (
    <article className="flex flex-col gap-3">
      <p className="text-mute">{sectionTitle}</p>
      <h2>{article.title}</h2>
      <p>{article.summary}</p>
      {paragraphs.map((paragraph, index) => (
        <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
      ))}
    </article>
  );
}
