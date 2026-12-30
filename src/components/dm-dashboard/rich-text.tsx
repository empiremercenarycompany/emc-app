import type { RichParagraph } from "@/lib/dm-dashboard/types";

export function RichText({
  paragraphs,
  onInternal,
}: {
  paragraphs: RichParagraph[];
  onInternal?: (id: string) => void;
}) {
  return (
    <div className="dm-live-copy">
      {paragraphs.map((paragraph) => (
        <p
          key={paragraph.id}
          id={paragraph.id}
          className={`dm-live-p dm-live-${paragraph.kind}`}
          style={{
            marginLeft: paragraph.listLevel != null ? `${(paragraph.listLevel + 1) * 0.9}rem` : undefined,
            background: paragraph.fill ? `#${paragraph.fill}` : undefined,
            borderLeft: paragraph.border ? `4px solid #${paragraph.border}` : undefined,
            color: paragraph.kind === "read-aloud" ? "#1a4f9c" : paragraph.fill === "1F3864" ? "#fff" : undefined,
            fontFamily: paragraph.kind === "read-aloud" ? "Georgia, serif" : undefined,
          }}
        >
          {paragraph.listLevel != null ? "• " : null}
          {paragraph.runs.map((run, index) => {
            const style = {
              fontWeight: run.bold ? 600 : 300,
              fontStyle: run.italic ? "italic" : undefined,
              textDecoration: run.underline ? "underline" : undefined,
              color: run.color && paragraph.kind !== "read-aloud" ? `#${run.color}` : undefined,
              background: run.highlight === "yellow" ? "#fff3b0" : run.highlight === "green" ? "#c8f0c8" : undefined,
              fontFamily: run.font ?? undefined,
            } as const;
            if (run.internalId && onInternal) {
              return (
                <button key={index} type="button" className="dm-live-link" style={style} onClick={() => onInternal(run.internalId as string)}>
                  {run.text}
                </button>
              );
            }
            if (run.href && !run.unresolved) {
              return (
                <a key={index} href={run.href} style={style} rel="noreferrer">
                  {run.text}
                </a>
              );
            }
            return (
              <span key={index} style={style}>
                {run.text}
                {run.unresolved ? " (unresolved link)" : ""}
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}
