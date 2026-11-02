import { CX, CY, cycle, grid, range, row, staggered, type MotifDraw } from "./draw";
import { box, dot, pointer, seg, slotCenter, stepping, travel } from "./parts";

// ── Storage engines ─────────────────────────────────────────────────────────

/** A search walking from the root through one inner node to a leaf. */
export const dbBtree: MotifDraw = ({ int }) => {
  const centers = [40, 120, 200];
  const inner = int(0, 2);
  const leaf = int(0, 1);
  const leafCenter = (parent: number, side: number) => centers[parent] + (side ? 21 : -21);
  const walk = 4.5;
  return (
    <>
      {centers.map((x, i) => seg(CX, 36, x, 62, "ln faint", i))}
      {centers.flatMap((x, i) => [-21, 21].map((shift) => seg(x, 78, x + shift, 104, "ln faint", `${i}${shift}`)))}
      {row(2, 84, 20, 72, 16)}
      {centers.map((x) => <g key={x}>{row(2, x - 28, 62, 56, 16, () => "fl", () => undefined, 2)}</g>)}
      {centers.flatMap((x, i) => [-21, 21].map((shift) => <g key={`${i}${shift}`}>{row(2, x + shift - 17, 104, 34, 14, () => "fl", () => undefined, 2)}</g>))}
      {box(84, 20, 72, 16, "hot a-flash", "r0", cycle(walk, 0))}
      {box(centers[inner] - 28, 62, 56, 16, "hot a-flash", "r1", cycle(walk, walk / 4))}
      {box(leafCenter(inner, leaf) - 17, 104, 34, 14, "hot a-flash", "r2", cycle(walk, walk / 2))}
    </>
  );
};

/** A full node splitting in two and pushing its middle key up. */
export const dbBtreeSplit: MotifDraw = ({ int }) => {
  const keys = int(5, 7);
  const half = Math.floor(keys / 2);
  const timing = cycle(5);
  return (
    <>
      <g className="a-fadeout" style={timing}>
        {row(keys, 30, 62, 180, 26, (i) => (i === half ? "fl lit" : "fl"))}
      </g>
      <g className="a-fadein" style={timing}>
        {row(1, CX - 14, 26, 28, 24, () => "hot")}
        {seg(CX, 50, 62, 90)}
        {seg(CX, 50, 178, 90)}
        {row(half, 22, 92, 80, 24)}
        {row(keys - half - 1, 138, 92, 80, 24)}
      </g>
    </>
  );
};

/** Writes land in a memtable, flush to level 0 and cascade into ever larger sorted files. */
export const dbLsm: MotifDraw = ({ int }) => {
  const levels = [60, 100, 150, 210];
  const flushSeconds = int(3, 4);
  return (
    <>
      {box(CX - 30, 16, 60, 14, "fl lit")}
      <rect className="hot a-grow" x={CX - 30} y={16} width={60} height={14} rx={4} style={cycle(flushSeconds)} />
      {levels.map((width, level) => row(level + 2, CX - width / 2, 42 + level * 24, width, 14, () => "fl", () => undefined, 2))}
      {levels.slice(0, -1).map((width, level) => (
        <g key={level}>
          {dot(CX, 36 + level * 24 + 5, 3.5, "hot a-hop", level, { ...cycle(flushSeconds, level * (flushSeconds / 4)), ...travel(0, 19) })}
          {box(CX - levels[level + 1] / 2, 42 + (level + 1) * 24, levels[level + 1], 14, "hot a-flash", `m${level}`, cycle(flushSeconds, level * (flushSeconds / 4) + flushSeconds / 3))}
        </g>
      ))}
    </>
  );
};

/** Each change is appended to the log first; the table pages catch up afterwards. */
export const dbWal: MotifDraw = ({ int }) => {
  const entries = int(6, 9);
  const step = 0.42;
  const loop = entries * step + 1.5;
  return (
    <>
      {row(entries, 18, 28, 204, 20, () => "fl")}
      {row(entries, 18, 28, 204, 20, () => "hot a-infect", (i) => staggered(i, step, loop))}
      {range(Math.min(entries, 6)).map((i) => {
        const x = slotCenter(i, entries, 18, 204);
        return seg(x, 50, x, 84, "ln faint dash", i);
      })}
      {row(Math.min(entries, 6), 18, 84, 204, 30, () => "fl")}
      {row(Math.min(entries, 6), 18, 84, 204, 30, () => "hot a-infect", (i) => staggered(i, step, loop + 0.2))}
      <rect className="band a-sweepx" x={14} y={22} width={3} height={32} style={cycle(loop)} />
    </>
  );
};

/** Row versions in a chain; readers keep their snapshot while a newer version is written. */
export const dbMvcc: MotifDraw = ({ int }) => {
  const versions = int(3, 4);
  const width = 36;
  const pitch = (200 - width) / (versions - 1);
  const x = (i: number) => 20 + i * pitch;
  return (
    <>
      {range(versions - 1).map((i) => seg(x(i) + width, 80, x(i + 1), 80, "ln", i))}
      {range(versions).map((i) => (i === versions - 1 ? box(x(i), 64, width, 32, "fl lit a-fadein", i, cycle(5)) : box(x(i), 64, width, 32, i === 0 ? "fl lit" : "fl", i)))}
      {pointer(x(0) + width / 2, 58, "hot", "old")}
      {pointer(x(0) + width / 2, 58, "hot a-move", "new", { ...cycle(2.5), ...travel(x(versions - 1) - x(0)), ...stepping(versions - 1) })}
      {seg(20, 112, 220, 112, "ln faint dash")}
      <rect className="band a-sweepx" x={14} y={104} width={3} height={16} style={cycle(5)} />
    </>
  );
};

/** Two candidate plans are costed; the cheaper one is kept. */
export const dbPlanner: MotifDraw = ({ int }) => {
  const costs = [int(70, 92), int(26, 46)];
  const plan = (originX: number, index: number) => (
    <g key={index}>
      {box(originX + 26, 20, 44, 16, "fl", "top")}
      {seg(originX + 48, 36, originX + 26, 56)}
      {seg(originX + 48, 36, originX + 70, 56)}
      {box(originX + 8, 56, 36, 16, "fl", "l")}
      {box(originX + 52, 56, 36, 16, "fl", "r")}
      <rect className="ln wide" x={originX} y={92} width={costs[index]} height={8} rx={3} />
      <rect className={index === 1 ? "hot a-bar" : "fl lit a-bar"} x={originX} y={92} width={costs[index]} height={8} rx={3} style={cycle(2.4)} />
    </g>
  );
  return (
    <>
      {plan(12, 0)}
      {plan(132, 1)}
      <rect className="fl lit a-fadein" x={128} y={14} width={100} height={96} rx={8} style={cycle(4)} />
      {seg(CX, 20, CX, 110, "ln faint dash")}
    </>
  );
};

// ── Query processing ────────────────────────────────────────────────────────

/** The small side builds a hash table, then every row of the big side probes one bucket. */
export const dbHashJoin: MotifDraw = ({ int, secs }) => {
  const buckets = int(4, 5);
  const bucketY = (i: number) => 22 + i * (100 / buckets);
  const height = 100 / buckets - 4;
  return (
    <>
      {grid(1, buckets, 96, 22, 48, 100 - 4, () => "fl")}
      {range(buckets).map((i) => box(104, bucketY(i) + 2, 32, height - 4, "hot a-infect", i, { ...secs(2.5, 4) }))}
      {range(3).map((i) => dot(26, 40 + i * 28, 4.5, "fl lit", `b${i}`))}
      {range(buckets).map((i) => dot(26, 40 + (i % 3) * 28, 3, "hot a-hop", `s${i}`, { ...cycle(2.4, i * 0.3), ...travel(70, bucketY(i) + height / 2 - 40 - (i % 3) * 28) }))}
      {range(buckets).map((i) => dot(214, 30 + i * 22, 3.5, "hot a-hop", `p${i}`, { ...cycle(2.2, 1 + i * 0.4), ...travel(-76, bucketY(i % buckets) + height / 2 - 30 - i * 22) }))}
    </>
  );
};

/** For every outer row the inner side is scanned end to end. */
export const dbNestedLoop: MotifDraw = ({ int }) => {
  const rows = int(4, 6);
  const columns = int(8, 11);
  const pitch = 100 / rows;
  const inner = 1.4;
  return (
    <>
      {grid(columns, rows, 20, 22, 200, 100 - 3, () => "fl")}
      <g className="a-move" style={{ ...cycle(inner * rows), ...travel(0, pitch * (rows - 1)), ...stepping(rows - 1) }}>
        {box(20, 22, 200, pitch - 3, "fl lit")}
        <rect className="hot a-sweepx" x={14} y={22} width={5} height={pitch - 3} rx={2} style={{ ...cycle(inner) }} />
      </g>
    </>
  );
};

/** Two sorted inputs advance a pointer each; equal keys line up and join. */
export const dbMergeJoin: MotifDraw = ({ int }) => {
  const cells = int(7, 9);
  const left = cycle(cells * 0.7);
  const right = cycle(cells * 0.7 * 1.15);
  const cellWidth = 200 / cells;
  return (
    <>
      {row(cells, 20, 34, 200, 20, (i) => (i % 3 === 0 ? "fl lit" : "fl"))}
      {row(cells, 20, 96, 200, 20, (i) => (i % 2 === 0 ? "fl lit" : "fl"))}
      {pointer(20 + cellWidth / 2, 30, "hot a-move", "a", { ...left, ...travel(200 - cellWidth), ...stepping(cells - 1) })}
      {pointer(20 + cellWidth / 2, 124, "hot a-move", "b", { ...right, ...travel(200 - cellWidth), ...stepping(cells - 1) }, true)}
      {range(cells).filter((i) => i % 6 === 0).map((i) => seg(slotCenter(i, cells, 20, 200), 54, slotCenter(i, cells, 20, 200), 96, "trace a-flash", i))}
    </>
  );
};

// ── Transactions ────────────────────────────────────────────────────────────

/** Two transactions on a time axis; the second reads what the first has not committed yet. */
export const dbIsolation: MotifDraw = ({ int }) => {
  const commitAt = int(120, 160);
  const loop = 6;
  return (
    <>
      {seg(14, 46, 226, 46)}
      {seg(14, 104, 226, 104)}
      {box(30, 34, commitAt - 30, 24, "fl lit")}
      <path className="trace a-draw" pathLength={1} d={`M ${commitAt - 40} 58 L ${commitAt - 40} 92`} style={cycle(loop)} />
      {box(60, 92, 100, 24, "fl")}
      <circle className="hot a-ping" cx={commitAt} cy={46} r={5} style={cycle(loop)} />
      <rect className="band a-sweepx" x={14} y={26} width={3} height={100} style={cycle(loop)} />
    </>
  );
};

/** Two transactions each hold one lock and wait for the other's. */
export const dbDeadlock: MotifDraw = () => {
  const loop = 4.5;
  return (
    <>
      <circle className="ln dash a-ripple" cx={CX} cy={CY} r={14} style={cycle(loop)} />
      {seg(170, 48, 70, 48, "ln wide")}
      {seg(70, 106, 170, 106, "ln wide")}
      <path className="trace a-draw" pathLength={1} d="M 66 56 L 66 98" style={cycle(loop)} />
      <path className="trace a-draw" pathLength={1} d="M 174 98 L 174 56" style={cycle(loop, loop / 2)} />
      {[[60, 48], [60, 106]].map(([x, y]) => dot(x, y, 9, "fl lit", `t${y}`))}
      {[[180, 48], [180, 106]].map(([x, y]) => box(x - 9, y - 9, 18, 18, "fl", `r${y}`))}
    </>
  );
};

/** The primary appends to its log and each replica applies it a little later. */
export const dbReplicationStream: MotifDraw = ({ int }) => {
  const replicas = int(2, 3);
  const laneY = (i: number) => 36 + i * (84 / Math.max(1, replicas - 1));
  return (
    <>
      {row(1, 14, 56, 40, 40, () => "fl lit")}
      {range(replicas).map((i) => (
        <g key={i}>
          {seg(54, 76, 160, laneY(i), "ln faint")}
          {box(160, laneY(i) - 10, 56, 20, "fl", "r")}
          <rect className="hot a-grow" x={160} y={laneY(i) - 10} width={56} height={20} rx={6} style={cycle(2.6 + i * 0.7)} />
          {range(3).map((k) => dot(54, 76, 3, "hot a-hop", k, { ...cycle(2.4, k * 0.8 + i * 0.25), ...travel(106, laneY(i) - 76) }))}
        </g>
      ))}
    </>
  );
};

// ── Storage layout ──────────────────────────────────────────────────────────

/** A full scan sweeps every row; an index lookup walks three nodes. */
export const dbIndexVsScan: MotifDraw = ({ int }) => {
  const rows = int(5, 7);
  const target = int(1, rows - 2);
  return (
    <>
      {grid(2, rows, 14, 22, 92, 100, () => "fl", () => undefined, 2)}
      <rect className="band a-scan" x={14} y={20} width={92} height={10} style={cycle(2.6)} />
      {seg(160, 28, 160, 44)}
      {seg(160, 44, 128, 70)}
      {seg(160, 44, 192, 70)}
      {box(142, 20, 36, 12, "fl")}
      {box(110, 70, 36, 12, "fl")}
      {box(174, 70, 36, 12, "fl")}
      {seg(128, 82, 128, 104)}
      {seg(192, 82, 192, 104)}
      {box(116, 104, 24, 12, "fl")}
      {box(180, 104, 24, 12, "fl")}
      {box(142, 20, 36, 12, "hot a-flash", "p0", cycle(3))}
      {box(174, 70, 36, 12, "hot a-flash", "p1", cycle(3, 0.4))}
      {box(180, 104, 24, 12, "hot a-flash", "p2", cycle(3, 0.8))}
      <rect className="hot a-flash" x={14} y={22 + target * (100 / rows)} width={92} height={100 / rows - 2} rx={3} style={cycle(3, 1.2)} />
    </>
  );
};

/** A clock hand sweeps the page frames, evicting the first one not used since the last pass. */
export const dbBufferPool: MotifDraw = ({ int, secs }) => {
  const frames = int(8, 11);
  const radius = 46;
  return (
    <>
      <circle className="ln dash" cx={CX} cy={CY} r={radius} />
      {range(frames).map((i) => {
        const angle = (i / frames) * Math.PI * 2;
        const x = CX + Math.cos(angle) * radius;
        const y = CY + Math.sin(angle) * radius * 0.85;
        return dot(x, y, 6.5, i % 3 === 0 ? "fl lit a-blink" : "fl", i, i % 3 === 0 ? secs(1.8, 3) : undefined);
      })}
      <g className="a-spin" style={cycle(6)}>
        <line className="ln wide" x1={CX} y1={CY} x2={CX + radius - 8} y2={CY} />
      </g>
      {dot(CX, CY, 4)}
    </>
  );
};

/** Slot directory grows from the front of a page, tuples from the back, until they meet. */
export const dbSlottedPage: MotifDraw = ({ int }) => {
  const tuples = int(5, 7);
  const loop = tuples * 0.8 + 2.5;
  const slotWidth = 14;
  return (
    <>
      {box(20, 26, 200, 98, "fl dashbox")}
      {range(tuples).map((i) => box(26 + i * (slotWidth + 3), 32, slotWidth, 16, "hot a-fadein", `s${i}`, staggered(i, 0.8, loop)))}
      {range(tuples).map((i) => {
        const width = 22 + ((i * 17) % 18);
        const y = 118 - (i + 1) * 13;
        return box(214 - width, y, width, 11, "fl lit a-fadein", `t${i}`, staggered(i, 0.8, loop));
      })}
    </>
  );
};

/** A row store reads whole records; a column store reads only the column a query needs. */
export const dbColumnar: MotifDraw = ({ int }) => {
  const rows = 5;
  const columns = 4;
  const picked = int(0, rows - 1);
  const column = int(0, columns - 1);
  const loop = 3.2;
  const gridWidth = 92;
  const cell = (originX: number) => grid(columns, rows, originX, 24, gridWidth, 96, () => "fl", () => undefined, 2);
  const rowHeight = (96 - 2 * (rows - 1)) / rows;
  const columnWidth = (gridWidth - 2 * (columns - 1)) / columns;
  return (
    <>
      {cell(16)}
      {cell(132)}
      {box(16, 24 + picked * (rowHeight + 2), gridWidth, rowHeight, "hot a-blink", "row", cycle(loop))}
      {box(132 + column * (columnWidth + 2), 24, columnWidth, 96, "hot a-blink", "column", cycle(loop, loop / 2))}
      {seg(CX, 20, CX, 124, "ln faint dash")}
    </>
  );
};
