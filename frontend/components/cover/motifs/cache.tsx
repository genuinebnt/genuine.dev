import { CX, cycle, grid, range, type MotifDraw } from "./draw";
import { box, dot, pointer, seg, travel } from "./parts";

/** Recent use moves an entry to the front; the entry at the back is the one evicted. */
export const cacheLru: MotifDraw = ({ int }) => {
  const slots = int(5, 6);
  const width = 200 / slots - 4;
  const pitch = 200 / slots;
  const promoted = int(2, slots - 2);
  const loop = 4;
  const slotX = (i: number) => 20 + i * pitch;
  return (
    <>
      {range(slots).map((i) => box(slotX(i), 56, width, 38, i === 0 ? "fl lit" : "fl", i))}
      {box(slotX(slots - 1), 56, width, 38, "hot a-fadeout", "evict", cycle(loop))}
      {box(slotX(0), 56, width, 38, "hot a-fadein", "enter", cycle(loop))}
      {box(slotX(promoted), 56, width, 38, "fl lit a-move", "promote", { ...cycle(loop / 2), ...travel(slotX(0) - slotX(promoted)) })}
      {pointer(slotX(0) + width / 2, 50, "hot", "mru")}
      {seg(slotX(slots - 1) + width / 2, 100, slotX(slots - 1) + width / 2, 116, "ln wide")}
    </>
  );
};

/** Entries carry hit counts; the one with the fewest is evicted, however recently it was used. */
export const cacheLfu: MotifDraw = ({ int, secs }) => {
  const bars = int(5, 7);
  const heights = range(bars).map(() => int(24, 90));
  const lowest = heights.indexOf(Math.min(...heights));
  const pitch = 200 / bars;
  return (
    <>
      {seg(16, 122, 224, 122, "ln")}
      {heights.map((h, i) => (
        <g key={i}>
          {box(20 + i * pitch, 122 - h, pitch - 8, h, "fl lit")}
          {i !== lowest && <rect className="hot a-bar" x={20 + i * pitch} y={122 - h} width={pitch - 8} height={h} rx={4} style={{ ...secs(1.6, 3), opacity: 0.5 }} />}
        </g>
      ))}
      {box(20 + lowest * pitch, 122 - heights[lowest], pitch - 8, heights[lowest], "hot a-fadeout", "evict", cycle(4))}
    </>
  );
};

const tiers = (left: string, middle: string, right: string) => (
  <>
    {box(14, 54, 46, 42, left)}
    {box(97, 54, 46, 42, middle)}
    {box(180, 54, 46, 42, right)}
    {seg(60, 75, 97, 75)}
    {seg(143, 75, 180, 75)}
  </>
);

/** A hit answers from the cache; a miss goes to the database and fills the cache on the way back. */
export const cacheAside: MotifDraw = () => (
  <>
    {tiers("fl", "fl lit", "fl")}
    {dot(60, 75, 3.5, "hot a-hop", "hit", { ...cycle(2.2), ...travel(37) })}
    {dot(60, 75, 3.5, "hot a-hop", "miss", { ...cycle(4.4, 1.1), ...travel(37) })}
    {dot(143, 75, 3.5, "hot a-hop", "fetch", { ...cycle(4.4, 2.2), ...travel(37) })}
    {box(97, 54, 46, 42, "hot a-flash", "fill", cycle(4.4, 3.3))}
  </>
);

/** Every write lands in the cache and the database before it is acknowledged. */
export const cacheWriteThrough: MotifDraw = () => (
  <>
    {tiers("fl", "fl lit", "fl")}
    {dot(60, 75, 3.5, "hot a-hop", "app", { ...cycle(3), ...travel(37) })}
    {dot(143, 75, 3.5, "hot a-hop", "db", { ...cycle(3, 1), ...travel(37) })}
    {dot(180, 50, 3, "hot a-hop", "ack", { ...cycle(3, 2), ...travel(-166) })}
    {seg(16, 50, 224, 50, "ln faint dash")}
  </>
);

/** Writes are absorbed by the cache and flushed to the database later, in a batch. */
export const cacheWriteBack: MotifDraw = ({ int }) => {
  const dirty = int(3, 5);
  return (
    <>
      {tiers("fl", "fl", "fl")}
      {range(dirty).map((i) => dot(60, 75, 3, "hot a-hop", `w${i}`, { ...cycle(1.6, i * 0.5), ...travel(37) }))}
      {grid(2, 2, 104, 60, 32, 30, (r, c) => (r * 2 + c < dirty ? "hot a-flash" : "fl"), (r, c) => cycle(6, (r * 2 + c) * 0.2), 3)}
      {range(3).map((i) => dot(143, 66 + i * 9, 3, "hot a-hop", `f${i}`, { ...cycle(6, 4.2 + i * 0.1), ...travel(37, 0) }))}
    </>
  );
};

/** When the source changes, a ripple marks every copy stale; each is refilled on its next read. */
export const cacheInvalidation: MotifDraw = ({ int }) => {
  const columns = int(4, 5);
  const loop = 4.4;
  return (
    <>
      {box(14, 56, 30, 38, "fl lit")}
      <circle className="ln a-ripple" cx={44} cy={75} r={12} style={cycle(loop)} />
      {grid(columns, 3, 70, 30, 150, 90, () => "fl lit")}
      {grid(columns, 3, 70, 30, 150, 90, () => "hot a-flash", (_, column) => cycle(loop, 0.4 + column * 0.35))}
    </>
  );
};

/** Users are served from the nearest edge; only a miss travels all the way to the origin. */
export const cacheCdn: MotifDraw = ({ int }) => {
  const edges = [44, 120, 196];
  const missing = int(0, 2);
  return (
    <>
      {edges.map((x) => seg(CX, 36, x, 74, "ln faint", `o${x}`))}
      {box(CX - 26, 20, 52, 18, "fl lit")}
      {edges.map((x, i) => (
        <g key={x}>
          {box(x - 20, 74, 40, 18, "fl", "e")}
          {seg(x, 92, x, 118, "ln faint")}
          {dot(x, 126, 5, "fl lit", "u")}
          {dot(x, 118, 3, "hot a-hop", "get", { ...cycle(2.2, i * 0.7), ...travel(0, -26) })}
        </g>
      ))}
      {dot(edges[missing], 74, 3, "hot a-hop", "miss", { ...cycle(4.4, 1.2), ...travel(CX - edges[missing], -38) })}
    </>
  );
};

/** An expired hot key sends every waiting request to the database at once. */
export const cacheStampede: MotifDraw = ({ int }) => {
  const requests = int(5, 7);
  return (
    <>
      {box(96, 54, 40, 42, "fl dashbox")}
      {box(190, 48, 34, 54, "fl lit")}
      <rect className="hot a-ping" x={190} y={48} width={34} height={54} rx={10} style={{ ...cycle(3.2, 1.6), opacity: 0.5 }} />
      {range(requests).map((i) => {
        const y = 24 + i * (102 / requests);
        return dot(14, y, 3, "hot a-hop", `q${i}`, { ...cycle(3.2, i * 0.08), ...travel(82, 75 - y) });
      })}
      {range(requests).map((i) => dot(136, 75, 3, "hot a-hop", `d${i}`, { ...cycle(3.2, 1.2 + i * 0.05), ...travel(54, (i - requests / 2) * 5) }))}
      {seg(CX - 20, 114, CX + 20, 114, "ln faint dash")}
    </>
  );
};

/** Each entry has a time to live that drains; at zero it is dropped and loaded again. */
export const cacheTtl: MotifDraw = ({ int, secs }) => {
  const entries = int(4, 5);
  const pitch = 100 / entries;
  return (
    <>
      {range(entries).map((i) => (
        <g key={i}>
          {box(20, 24 + i * pitch, 38, pitch - 8, "fl lit")}
          {box(66, 24 + i * pitch, 154, pitch - 8, "fl")}
          <rect className="hot a-drain" x={66} y={24 + i * pitch} width={154} height={pitch - 8} rx={5} style={{ ...secs(2.5, 6), opacity: 0.8 }} />
        </g>
      ))}
    </>
  );
};
