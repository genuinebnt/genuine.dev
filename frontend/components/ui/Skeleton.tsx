import type { CSSProperties } from "react";

/** One shimmering bar. Sizes are the real content's, so the page does not jump when it arrives. */
export function Bar({ width, height, radius, delay }: { width?: string; height?: number; radius?: number; delay?: number }) {
  const style: CSSProperties = {
    width,
    height,
    borderRadius: radius,
    animationDelay: delay ? `${delay}ms` : undefined,
  };
  return <span className="k-sk" style={style} />;
}

const rows = (count: number, height: number) =>
  Array.from({ length: count }, (_, index) => <Bar key={index} height={height} radius={10} delay={index * 80} />);

function Panel({ rowCount }: { rowCount: number }) {
  return (
    <section className="ly-pn">
      <Bar width="40%" height={10} />
      {rows(rowCount, 14)}
    </section>
  );
}

const PageHead = () => (
  <div className="ly-head">
    <div className="ly-ttl">
      <Bar width="120px" height={10} />
      <Bar width="320px" height={34} radius={10} />
    </div>
  </div>
);

/** What a screen reader hears instead of the shimmer. */
const Busy = () => <span className="k-sk-live" role="status">Loading…</span>;

/** Writing, topic and series pages: head, rail, a column of cards, a side panel. */
export function ListSkeleton() {
  return (
    <div className="ly-page" aria-busy="true">
      <PageHead />
      <div className="ly-lay">
        <aside className="ly-lp"><Panel rowCount={5} /><Panel rowCount={4} /></aside>
        <div className="ly-cp">{rows(6, 84)}</div>
        <aside className="ly-rp"><Panel rowCount={3} /></aside>
      </div>
      <Busy />
    </div>
  );
}

/** Posts, wiki pages and TIL: a title, a run of text, one figure, a side panel. */
export function ArticleSkeleton() {
  return (
    <div className="ly-page" aria-busy="true">
      <div className="ly-lay tworight">
        <div className="ly-cp">
          <Bar width="140px" height={10} />
          <Bar width="80%" height={44} radius={10} />
          <Bar width="40%" />
          {[100, 96, 100, 88, 100, 92, 70].map((width, index) => <Bar key={index} width={`${width}%`} height={13} />)}
          <Bar height={160} radius={14} />
          {[100, 94, 100, 60].map((width, index) => <Bar key={index} width={`${width}%`} height={13} />)}
        </div>
        <aside className="ly-rp"><Panel rowCount={6} /></aside>
      </div>
      <Busy />
    </div>
  );
}

/** Admin lists: a head over a filter bar and rows. */
export function TableSkeleton() {
  return (
    <div className="ly-page" aria-busy="true">
      <PageHead />
      <section className="ly-pn">
        <Bar height={34} radius={9} />
        {rows(8, 38)}
      </section>
      <Busy />
    </div>
  );
}
