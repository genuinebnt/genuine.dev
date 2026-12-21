import type { DiscoverResult, GraphNode, ReadingPath } from "../../lib/api";
import { readNext } from "../../lib/discoverFallback";
import { ReadStep } from "./ReadFilter";
import { SaveReadingList } from "./SaveReadingList";
import EmptyState from "../ui/EmptyState";

type Step = { slug: string; title: string; href: string; minutes: number; reason: string; here?: boolean; start?: boolean };

function Steps({ steps, from, last }: { steps: Step[]; from: number; last: number }) {
  return (
    <ol className="ly-path num" style={{ "--c": "var(--fnc)" } as React.CSSProperties}>
      {steps.map((step, offset) => (
        <li key={step.slug}>
          <ReadStep slug={step.slug} href={step.href} current={from + offset === last && !!step.here}>
            <i>{from + offset + 1}</i>
            <div>
              <b>{step.title}</b>
              <span>{step.reason}</span>
            </div>
            <em>{step.here ? "you are here" : step.start ? "start" : `${step.minutes} min`}</em>
          </ReadStep>
        </li>
      ))}
    </ol>
  );
}

/**
 * "Read first": the pages to read before the source, in order, ending at it. With nothing to read first (the
 * usual case) the source is step one and the closest pages by shared tags follow, each with its reason, so the
 * view is never empty. Steps the reader has already read show as done.
 */
export function ReadingPathView({
  path,
  anchor,
  results,
  pages,
  count,
}: {
  path: ReadingPath | null;
  /** The page the path is for. Undefined only when the page list failed to load. */
  anchor: GraphNode | undefined;
  results: DiscoverResult[];
  pages: GraphNode[];
  /** How many pages follow the source when there are no prerequisites. */
  count: number;
}) {
  if (path && path.steps.length > 1) {
    const last = path.steps.length - 1;
    const steps: Step[] = path.steps.map((step, index) => ({
      slug: step.slug,
      title: step.title,
      href: step.href,
      minutes: step.reading_min,
      here: index === last,
      reason:
        index === last
          ? "Where you are heading."
          : step.ordered_by === "dependency"
            ? "The author says to read this first."
            : "Much of the writing links here, so it comes first.",
    }));
    return (
      <section className="ly-pn dsc-path">
        <h5 className="ly-pnh">
          <span>Read first · {path.total_min} min</span>
          <SaveReadingList slugs={steps.map((step) => step.slug)} />
        </h5>
        <Steps steps={steps} from={0} last={last} />
      </section>
    );
  }
  if (!anchor) {
    return <EmptyState title="Pick a page" text="A reading path starts from a page. Choose one on the left, or ask a question." />;
  }
  // A discovery result carries no reading time; the page list does.
  const minutes = new Map(pages.map((page) => [page.slug, page.reading_min]));
  const next = readNext(results, anchor.slug, count);
  const start: Step = {
    slug: anchor.slug,
    title: anchor.title,
    href: anchor.href,
    minutes: anchor.reading_min,
    start: true,
    reason: "Nothing asks to be read before this one, so the path starts here.",
  };
  const rest: Step[] = next.map(({ result, reason }) => ({
    slug: result.slug,
    title: result.title,
    href: result.href,
    minutes: minutes.get(result.slug) ?? 1,
    reason,
  }));
  const total = start.minutes + rest.reduce((sum, step) => sum + step.minutes, 0);
  return (
    <section className="ly-pn dsc-path">
      <h5 className="ly-pnh">
        <span>
          Start here · then read next · {total} min
        </span>
        <SaveReadingList slugs={[start, ...rest].map((step) => step.slug)} />
      </h5>
      <Steps steps={[start]} from={0} last={-1} />
      {rest.length > 0 ? (
        <>
          <h6 className="dsc-sub">Read next · by shared tags</h6>
          <Steps steps={rest} from={1} last={-1} />
        </>
      ) : (
        <p className="dsc-note">No other page shares a tag with this one yet, so the path is just this page.</p>
      )}
    </section>
  );
}
