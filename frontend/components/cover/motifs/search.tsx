import { CX, cycle, grid, range, row, type MotifDraw } from "./draw";
import { box, dot, seg, travel } from "./parts";

/** Terms point at the documents containing them; a query reads just its terms' posting lists. */
export const searchInverted: MotifDraw = ({ int }) => {
  const terms = 4;
  const hit = int(0, terms - 1);
  const termY = (i: number) => 24 + i * 28;
  return (
    <>
      {range(3).map((i) => box(14, 30 + i * 32, 32, 22, "fl lit", `d${i}`))}
      {range(terms).map((i) => box(92, termY(i), 40, 18, "fl", `t${i}`))}
      {range(terms).flatMap((i) => [i % 3, (i + 1) % 3].map((d) => seg(46, 41 + d * 32, 92, termY(i) + 9, "ln faint", `${i}${d}`)))}
      {range(terms).map((i) => <g key={i}>{row(1 + ((i * 2) % 4), 148, termY(i), 18 * (1 + ((i * 2) % 4)), 18, () => "fl lit", () => undefined, 2)}</g>)}
      {box(92, termY(hit), 40, 18, "hot a-flash", "q", cycle(3.6))}
      {box(148, termY(hit), 72, 18, "hot a-flash", "p", cycle(3.6, 0.5))}
    </>
  );
};

/** Term frequency saturates, so the best-ranked documents win on more than repetition. */
export const searchBm25: MotifDraw = ({ int }) => {
  const results = int(4, 6);
  const widths = range(results).map((i) => 100 - i * (70 / results));
  return (
    <>
      {seg(16, 122, 104, 122, "ln")}
      {seg(16, 122, 16, 24, "ln")}
      <path className="trace a-draw" pathLength={1} d="M 16 122 C 30 60, 60 40, 104 36" style={cycle(4)} />
      {range(results).map((i) => (
        <g key={i}>
          {box(124, 24 + i * (100 / results), 100, 100 / results - 6, "fl", `b${i}`)}
          <rect className={i === 0 ? "hot a-grow" : "fl lit a-grow"} x={124} y={24 + i * (100 / results)} width={widths[i]} height={100 / results - 6} rx={4} style={cycle(4, i * 0.2)} />
        </g>
      ))}
    </>
  );
};

/** A prefix walks down shared letters; the words below it are the completions. */
export const searchTrie: MotifDraw = ({ int }) => {
  const branch = int(0, 2);
  const xs = [50, 120, 190];
  const walk = 5;
  return (
    <>
      {dot(CX, 22, 6, "fl lit")}
      {xs.map((x, i) => seg(CX, 28, x, 56, "ln faint", i))}
      {xs.map((x, i) => dot(x, 62, 6, "fl", i))}
      {xs.flatMap((x, i) => [-20, 20].map((shift) => seg(x, 68, x + shift, 98, "ln faint", `${i}${shift}`)))}
      {xs.flatMap((x) => [-20, 20].map((shift) => dot(x + shift, 104, 6, "fl", `${x}${shift}`)))}
      {dot(CX, 22, 6, "hot a-flash", "r", cycle(walk))}
      {dot(xs[branch], 62, 6, "hot a-flash", "m", cycle(walk, walk / 4))}
      {[-20, 20].map((shift) => dot(xs[branch] + shift, 104, 6, "hot a-flash", `l${shift}`, cycle(walk, walk / 2)))}
    </>
  );
};

/** Text is split into tokens, lower-cased and stripped of stop words before it is indexed. */
export const searchTokenize: MotifDraw = ({ int }) => {
  const chips = int(5, 7);
  const loop = 3.6;
  return (
    <>
      {box(100, 24, 14, 100, "fl lit")}
      {box(126, 24, 14, 100, "fl lit")}
      {range(chips).map((i) => {
        const y = 28 + i * (92 / chips);
        const stopWord = i % 3 === 1;
        return (
          <g key={i}>
            {box(16, y - 4, 30, 9, "hot a-hop", `in${i}`, { ...cycle(loop, i * 0.22), ...travel(52) })}
            {!stopWord && box(142, y - 4, 30, 9, "hot a-hop", `out${i}`, { ...cycle(loop, i * 0.22 + loop / 2), ...travel(56) })}
          </g>
        );
      })}
    </>
  );
};

/** The coordinator fans a query out to every shard and merges their best hits. */
export const searchScatterGather: MotifDraw = ({ int }) => {
  const shards = int(3, 5);
  const shardY = (i: number) => 24 + i * (100 / shards);
  const loop = 3.2;
  return (
    <>
      {box(14, 52, 40, 46, "fl lit")}
      {range(shards).map((i) => {
        const y = shardY(i) + 5;
        return (
          <g key={i}>
            {seg(54, 75, 170, y)}
            {box(170, shardY(i), 54, 100 / shards - 6, "fl", "s")}
            {dot(54, 75, 3, "hot a-hop", "out", { ...cycle(loop, 0), ...travel(116, y - 75) })}
            {dot(170, y, 3, "hot a-hop", "back", { ...cycle(loop, 1.4 + i * 0.12), ...travel(-116, 75 - y) })}
          </g>
        );
      })}
      {box(14, 52, 40, 46, "hot a-flash", "merged", cycle(loop, 2.6))}
    </>
  );
};

/** Edit distance fills a grid diagonally; the cheapest path through it is the best match. */
export const searchFuzzy: MotifDraw = ({ int }) => {
  const size = int(6, 8);
  const step = 0.18;
  const loop = size * 2 * step + 1.6;
  return (
    <>
      {grid(size, size, 54, 22, 132, 104, () => "fl", () => undefined, 2)}
      {grid(size, size, 54, 22, 132, 104, () => "hot a-flash", (r, c) => cycle(loop, (r + c) * step), 2)}
      <line className="trace a-draw" pathLength={1} x1={54} y1={22} x2={186} y2={126} style={cycle(loop, loop * 0.1)} />
    </>
  );
};

/** A B-tree rewrites pages in place; an LSM tree only appends, then merges in the background. */
export const searchBtreeVsLsm: MotifDraw = ({ int }) => {
  const leaf = int(0, 3);
  const leafX = (i: number) => 14 + i * 24;
  return (
    <>
      {seg(CX, 20, CX, 128, "ln faint dash")}
      {box(40, 22, 40, 14)}
      {range(4).map((i) => seg(60, 36, leafX(i) + 10, 78, "ln faint", i))}
      {range(4).map((i) => box(leafX(i), 78, 20, 24, "fl", `l${i}`))}
      {box(leafX(leaf), 78, 20, 24, "hot a-flash", "w", cycle(2.4))}
      {row(1, 134, 30, 90, 14, () => "fl lit")}
      <rect className="hot a-grow" x={134} y={30} width={90} height={14} rx={4} style={cycle(2.4)} />
      {box(134, 62, 90, 14, "fl")}
      {box(134, 94, 90, 14, "fl")}
      {dot(CX + 50, 48, 3, "hot a-hop", "f1", { ...cycle(2.4, 1.2), ...travel(0, 14) })}
      {dot(CX + 50, 80, 3, "hot a-hop", "f2", { ...cycle(2.4, 1.8), ...travel(0, 14) })}
    </>
  );
};
