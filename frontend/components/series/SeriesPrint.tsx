"use client";

import { useEffect } from "react";

export type PrintChapter = { part: number; title: string; html: string };

/**
 * A series as one book page (the Extras board's PDF and Print buttons): a title page, then every
 * part in reading order. The browser's print dialog is the PDF maker, so it opens on load.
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
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <article className="bk">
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
          {chapters.length} {chapters.length === 1 ? "part" : "parts"} · {minutes} min
        </span>
      </header>
      {chapters.map((chapter) => (
        <section key={chapter.part} className="bk-ch">
          <span className="k-cap">Part {chapter.part}</span>
          <h2>{chapter.title}</h2>
          <div className="px" dangerouslySetInnerHTML={{ __html: chapter.html }} />
        </section>
      ))}
    </article>
  );
}
