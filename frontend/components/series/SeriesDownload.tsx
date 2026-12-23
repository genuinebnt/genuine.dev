import Link from "next/link";
import { plural } from "../../lib/plural";
import { totalReadingMin, type SeriesRecord } from "../../lib/series";

/** "Take it with you" (Extras board): the series as one EPUB, or as a print view that saves to PDF. */
export function SeriesDownload({ series }: { series: SeriesRecord }) {
  const count = series.parts.length;
  if (count === 0) return null;
  const print = `/series/${series.slug}/print`;
  return (
    <section className="ly-pn sr-take" aria-label="Take it with you">
      <div className="sr-take-book">
        <span className="sr-take-cover" aria-hidden="true" />
        <div>
          <b>{series.name}</b>
          <div className="k-cap">
            {plural(count, "part")} · {totalReadingMin(series)} min
          </div>
        </div>
      </div>
      <div className="sr-take-acts">
        <a className="k-btn xs" href={`/api/series/${series.slug}/epub`} download>
          EPUB
        </a>
        <Link className="k-btn xs" href={print} target="_blank">
          PDF
        </Link>
        <Link className="k-btn xs" href={print} target="_blank">
          Print
        </Link>
      </div>
    </section>
  );
}
