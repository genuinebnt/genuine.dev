import type { ReadingPath } from "../../lib/api";
import { ReadStep } from "./ReadFilter";
import { SaveReadingList } from "./SaveReadingList";

/**
 * "Read first": the pages to read before the source, in order, ending at it.
 * Steps the reader has already read show as done.
 */
export function ReadingPathView({ path }: { path: ReadingPath | null }) {
  if (!path || path.steps.length <= 1) {
    return (
      <div className="k-empty">
        <h4>No path to this page yet</h4>
        <p>
          Nothing links to it, so there is nothing to read first. A page reached only through shared tags has
          neighbours, not prerequisites.
        </p>
      </div>
    );
  }
  const last = path.steps.length - 1;
  return (
    <section className="ly-pn dsc-path">
      <h5 className="ly-pnh">
        <span>Read first · {path.total_min} min</span>
        <SaveReadingList slugs={path.steps.map((step) => step.slug)} />
      </h5>
      <ol className="ly-path" style={{ "--c": "var(--fnc)" } as React.CSSProperties}>
        {path.steps.map((step, index) => (
          <li key={step.slug}>
            <ReadStep slug={step.slug} href={step.href} current={index === last}>
              <i />
              <div>
                <b>{step.title}</b>
                <span>
                  {index === last
                    ? "source"
                    : `${step.reading_min} min · ${step.ordered_by === "dependency" ? "ordered by the author" : "ordered by rank"}`}
                </span>
              </div>
              {index === last && <em>you are here</em>}
            </ReadStep>
          </li>
        ))}
      </ol>
    </section>
  );
}
