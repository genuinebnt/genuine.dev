import type { CSSProperties, ReactNode } from "react";
import PendingHeadline from "../motion/PendingHeadline";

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
const Busy = ({ of }: { of?: string }) => <span className="k-sk-live" role="status">{of ? `Loading ${of}…` : "Loading…"}</span>;

/** In place of a list, a table or a panel's figures until the server has answered. `of` tells a screen reader what is on its way; without it nothing is said. */
export function RowsWaiting({ of, count = 3, height = 38 }: { of?: string; count?: number; height?: number }) {
  return (
    <div className="k-wait">
      {rows(count, height)}
      {of && <Busy of={of} />}
    </div>
  );
}

/** In place of a page's panels, one under the other. */
export function PanelsWaiting({ of }: { of: string }) {
  return (
    <>
      {[4, 3].map((count, index) => (
        <section key={count} className="ly-pn">
          <Bar width="30%" height={10} />
          <RowsWaiting of={index === 0 ? of : undefined} count={count} />
        </section>
      ))}
    </>
  );
}

/** Under the real head of a page that is all figures or cards: its columns, until the server has answered. */
export function ColumnsWaiting({ of, rail, right = false }: { of: string; rail?: ReactNode; right?: boolean }) {
  return (
    <div className={`ly-lay k-wait-lay${right ? "" : " two"}`} aria-busy="true">
      {rail ?? <aside className="ly-lp" data-panel="left"><Panel rowCount={3} /><Panel rowCount={5} /></aside>}
      <div className="ly-cp" data-panel-main>
        <section className="ly-pn">
          <Bar width="30%" height={10} />
          <RowsWaiting of={of} count={1} height={200} />
        </section>
        <Panel rowCount={5} />
      </div>
      {right && <aside className="ly-rp" data-panel="right"><Panel rowCount={3} /><Panel rowCount={4} /></aside>}
    </div>
  );
}

/** Writing, topic and series pages: head, rail, a column of cards, a side panel. */
function ListSkeleton() {
  return (
    <div className="ly-page" aria-busy="true">
      <PageHead />
      <div className="ly-lay">
        <aside className="ly-lp" data-panel="left"><Panel rowCount={5} /><Panel rowCount={4} /></aside>
        <div className="ly-cp">{rows(6, 84)}</div>
        <aside className="ly-rp" data-panel="right"><Panel rowCount={3} /></aside>
      </div>
      <Busy />
    </div>
  );
}

const Lines = ({ widths }: { widths: number[] }) => widths.map((width, index) => <Bar key={index} width={`${width}%`} height={13} />);

/** A post: its three columns, with the clicked title already in place when a link brought the reader here. */
function PostSkeleton({ path }: { path: string }) {
  return (
    <div className="post-frame" aria-busy="true">
      <aside className="post-rail l" data-panel="left"><Panel rowCount={6} /></aside>
      <div className="post-main">
        <PendingHeadline path={path} fallback={<><Bar width="140px" height={10} /><Bar width="80%" height={44} radius={10} /></>} />
        <Bar width="40%" />
        <Lines widths={[100, 96, 100, 88, 100, 92, 70]} />
        <Bar height={160} radius={14} />
        <Lines widths={[100, 94, 100, 60]} />
      </div>
      <aside className="post-rail r" data-panel="right"><Panel rowCount={4} /></aside>
      <Busy />
    </div>
  );
}

/** Wiki pages and TIL: a title, a run of text, one figure, a side panel. */
function ArticleSkeleton({ path }: { path: string }) {
  return (
    <div className="ly-page" aria-busy="true">
      <div className="ly-lay tworight">
        <div className="ly-cp">
          <Bar width="140px" height={10} />
          <PendingHeadline path={path} fallback={<Bar width="80%" height={44} radius={10} />} />
          <Bar width="40%" />
          <Lines widths={[100, 96, 100, 88, 100, 92, 70]} />
          <Bar height={160} radius={14} />
          <Lines widths={[100, 94, 100, 60]} />
        </div>
        <aside className="ly-rp" data-panel="right"><Panel rowCount={6} /></aside>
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

const isUnder = (path: string, place: string) => path === place || path.startsWith(`${place}/`);

/** What stands in for the public page at `path` while it is on its way. Admin pages have theirs in `loading.tsx`. */
export function PageSkeleton({ path }: { path: string }) {
  if (path.startsWith("/writing/")) return <PostSkeleton path={path} />;
  if (isUnder(path, "/wiki") || isUnder(path, "/til")) return <ArticleSkeleton path={path} />;
  return <ListSkeleton />;
}
