import { CX, CY, cycle, grid, range, row, type MotifDraw } from "./draw";
import { box, dot, seg } from "./parts";

type Point = { x: number; y: number };

const scatter = (center: Point, count: number, spread: number, float: (min: number, max: number) => number): Point[] =>
  range(count).map(() => ({ x: center.x + float(-spread, spread), y: center.y + float(-spread * 0.7, spread * 0.7) }));

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Similar meanings land close together; the nearest points to a query are its results. */
export const vecEmbedding: MotifDraw = ({ int, float }) => {
  const centers = [{ x: 62, y: 52 }, { x: 170, y: 48 }, { x: 118, y: 110 }];
  const points = centers.flatMap((center) => scatter(center, int(5, 7), 26, float));
  const query = { x: float(80, 160), y: float(60, 100) };
  const nearest = [...points].sort((a, b) => distance(a, query) - distance(b, query)).slice(0, 3);
  return (
    <>
      {points.map((point, i) => dot(point.x, point.y, 3.5, "fl lit", i))}
      {nearest.map((point, i) => seg(query.x, query.y, point.x, point.y, "trace a-draw", `n${i}`))}
      {nearest.map((point, i) => dot(point.x, point.y, 4.5, "hot a-blink", `h${i}`, cycle(2.4, i * 0.2)))}
      <circle className="ln a-ripple" cx={query.x} cy={query.y} r={9} style={cycle(2.4)} />
      {dot(query.x, query.y, 5)}
    </>
  );
};

/** A search enters at the sparse top layer and drops a layer each time it stops improving. */
export const vecHnsw: MotifDraw = ({ int }) => {
  const layerY = [28, 74, 120];
  const counts = [3, 6, 10];
  const xs = (layer: number) => range(counts[layer]).map((i) => 24 + (i * 192) / (counts[layer] - 1));
  const start = int(0, 2);
  const path = [{ layer: 0, index: start }, { layer: 1, index: start * 2 + 1 }, { layer: 1, index: Math.min(5, start * 2 + 2) }, { layer: 2, index: Math.min(9, start * 3 + 3) }, { layer: 2, index: Math.min(9, start * 3 + 4) }];
  const step = 0.55;
  const loop = path.length * step + 1.4;
  return (
    <>
      {counts.map((count, layer) => (
        <g key={layer}>
          {seg(14, layerY[layer], 226, layerY[layer], "ln faint")}
          {xs(layer).map((x, i) => dot(x, layerY[layer], 4.5, "fl", i))}
        </g>
      ))}
      {path.map((node, i) => {
        const x = xs(node.layer)[node.index];
        return dot(x, layerY[node.layer], 6, "hot a-flash", `p${i}`, cycle(loop, i * step));
      })}
    </>
  );
};

/** Vectors are bucketed by nearest centroid; a query only searches the few closest buckets. */
export const vecIvf: MotifDraw = ({ int, float }) => {
  const centroids = [{ x: 60, y: 50 }, { x: 170, y: 48 }, { x: 56, y: 104 }, { x: 176, y: 102 }];
  const query = { x: float(90, 150), y: float(60, 90) };
  const ranked = centroids.map((c, i) => ({ i, d: distance(c, query) })).sort((a, b) => a.d - b.d);
  const probed = new Set(ranked.slice(0, 2).map((r) => r.i));
  return (
    <>
      {centroids.map((center, i) => (
        <g key={i}>
          <circle className={probed.has(i) ? "fl lit a-blink" : "ln faint dash"} cx={center.x} cy={center.y} r={32} style={probed.has(i) ? cycle(3) : undefined} />
          {scatter(center, int(4, 6), 26, float).map((point, k) => dot(point.x, point.y, 3, probed.has(i) ? "hot" : "fl", k))}
          {dot(center.x, center.y, 4.5, "fl lit", "c")}
        </g>
      ))}
      <circle className="ln a-ripple" cx={query.x} cy={query.y} r={8} style={cycle(3)} />
      {dot(query.x, query.y, 5, "hot")}
    </>
  );
};

/** Random hyperplanes cut the space; points that fall on the same side of all of them share a bucket. */
export const vecLsh: MotifDraw = ({ int, float }) => {
  const planes = range(3).map(() => float(0, Math.PI));
  const points = range(int(16, 22)).map(() => ({ x: float(20, 220), y: float(24, 126) }));
  const sideOf = (point: Point) => planes.map((angle) => Math.sign((point.x - CX) * Math.sin(angle) - (point.y - CY) * Math.cos(angle))).join();
  const query = points[0];
  return (
    <>
      {planes.map((angle, i) => {
        // Long enough to cross the drawing, short enough to stay inside the frame at any angle.
        const reach = Math.min(100, 56 / Math.max(Math.abs(Math.sin(angle)), 0.01));
        return <line key={i} className="ln dash" x1={CX - Math.cos(angle) * reach} y1={CY - Math.sin(angle) * reach} x2={CX + Math.cos(angle) * reach} y2={CY + Math.sin(angle) * reach} />;
      })}
      {points.map((point, i) => dot(point.x, point.y, 3.5, sideOf(point) === sideOf(query) ? "hot a-blink" : "fl lit", i, sideOf(point) === sideOf(query) ? cycle(2.2, i * 0.07) : undefined))}
      <circle className="ln a-ripple" cx={query.x} cy={query.y} r={8} style={cycle(2.2)} />
    </>
  );
};

/** A long vector is cut into chunks and each chunk is replaced by the index of its nearest codebook entry. */
export const vecProductQuantization: MotifDraw = ({ int }) => {
  const chunks = 4;
  const loop = 4.4;
  const chosen = range(chunks).map(() => int(0, 2));
  const chunkWidth = 48;
  const x = (i: number) => 16 + i * (chunkWidth + 4);
  return (
    <>
      {range(chunks).map((i) => <g key={i}>{row(3, x(i), 20, chunkWidth, 16, () => "fl lit", () => undefined, 2)}</g>)}
      {range(chunks).map((i) => (
        <g key={i}>
          {seg(x(i) + chunkWidth / 2, 38, x(i) + chunkWidth / 2, 56, "ln faint")}
          {range(3).map((k) => box(x(i), 58 + k * 17, chunkWidth, 13, "fl", k))}
          {box(x(i), 58 + chosen[i] * 17, chunkWidth, 13, "hot a-flash", "pick", cycle(loop, i * 0.4))}
        </g>
      ))}
      {grid(chunks, 1, 16, 122, 208, 12, () => "hot a-fadein", (_, c) => cycle(loop, c * 0.05), 4)}
    </>
  );
};

/** Similarity is the angle between two vectors, not the distance between their tips. */
export const vecCosine: MotifDraw = ({ float }) => {
  const reference = float(-0.5, 0.5);
  const length = 50;
  return (
    <>
      <circle className="ln faint dash" cx={CX} cy={CY} r={length} />
      <line className="ln wide" x1={CX} y1={CY} x2={CX + Math.cos(reference) * length} y2={CY + Math.sin(reference) * length} />
      <g className="a-spin" style={cycle(9)}>
        <line className="trace" x1={CX} y1={CY} x2={CX + length} y2={CY} />
        <circle className="hot" cx={CX + length} cy={CY} r={4} />
      </g>
      {dot(CX + Math.cos(reference) * length, CY + Math.sin(reference) * length, 4, "fl lit")}
      {dot(CX, CY, 3)}
    </>
  );
};
