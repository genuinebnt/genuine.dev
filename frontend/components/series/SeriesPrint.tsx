"use client";

import { useEffect, useRef } from "react";
import { chartsDrawn, drawMermaid } from "../../lib/mermaidBlocks";
import { plural } from "../../lib/plural";
import { renderMath } from "../DocInteractive";

export type PrintChapter = { part: number; title: string; html: string; url: string };

/** Longer than this the print dialog opens with whatever is drawn. */
const DRAWING_MS = 20_000;

/**
 * A series as one book page (the Extras board's PDF and Print buttons): a title page, then every
 * part in reading order. The browser's print dialog is the PDF maker, so it opens by itself once the
 * charts and formulas are drawn. What the reading blocks become on paper is `_print.scss`.
 */
export function SeriesPrint({
  name,
  description,
  minutes,
  chapters,
}: {
  name: string;
  description: string;
  minutes: number;
  chapters: PrintChapter[];
}) {
  const book = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = book.current;
    if (!root) return;
    let left = false;
    const stopCharts = drawMermaid(root);
    const late = new Promise((resolve) => window.setTimeout(resolve, DRAWING_MS));
    void Promise.race([Promise.allSettled([chartsDrawn(), renderMath(root), document.fonts.ready]), late]).then(() => {
      if (!left) window.print();
    });
    return () => {
      left = true;
      stopCharts();
    };
  }, []);

  return (
    <article className="bk" ref={book}>
      <div className="bk-bar">
        <span className="k-cap">Print view · choose “Save as PDF” as the printer to get a file</span>
        <button className="k-btn xs" type="button" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <header className="bk-title">
        <h1>{name}</h1>
        {description && <p>{description}</p>}
        <span className="k-cap">
          {plural(chapters.length, "part")} · {minutes} min
        </span>
      </header>
      {chapters.map((chapter) => (
        <section key={chapter.part} className="bk-ch">
          <span className="k-cap">Part {chapter.part}</span>
          <h2>{chapter.title}</h2>
          <p className="bk-live k-cap">
            Diagrams play and code runs at <a href={chapter.url}>{chapter.url.replace(/^https?:\/\//, "")}</a>
          </p>
          <div className="px" dangerouslySetInnerHTML={{ __html: chapter.html }} />
        </section>
      ))}
    </article>
  );
}
