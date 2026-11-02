import { CX, CY, H, TOP, W, cycle, grid, range, row, staggered, vars, type MotifDraw } from "./draw";
import { box, shuttle, travel } from "./systems-kit";

// ── Hardware ────────────────────────────────────────────────────────────────

const GATE_SHAPES = {
  and: "M88 45 H118 A30 30 0 0 1 118 105 H88 Z",
  or: "M86 45 Q122 45 150 75 Q122 105 86 105 Q104 75 86 45 Z",
  xor: "M92 45 Q128 45 154 75 Q128 105 92 105 Q110 75 92 45 Z M82 45 Q100 75 82 105",
  nand: "M88 45 H118 A30 30 0 0 1 118 105 H88 Z",
};

export const sysLogicGate: MotifDraw = ({ pick }) => {
  const kind = pick(["and", "or", "xor", "nand"] as const);
  const seconds = 3;
  const outputStart = kind === "nand" ? 160 : 150;
  return (
    <>
      <line className="ln" x1={24} y1={60} x2={90} y2={60} />
      <line className="ln" x1={24} y1={90} x2={90} y2={90} />
      <line className="ln" x1={outputStart} y1={75} x2={216} y2={75} />
      <path className="fl lit" d={GATE_SHAPES[kind]} />
      {kind === "nand" && <circle className="fl" cx={155} cy={75} r={5} />}
      {travel([24, 60], [86, 60], seconds, 0)}
      {travel([24, 90], [86, 90], seconds, seconds * 0.12)}
      {travel([outputStart, 75], [216, 75], seconds, seconds * 0.85, 3.5)}
    </>
  );
};

export const sysAlu: MotifDraw = ({ int }) => {
  const bits = int(5, 6);
  return (
    <>
      {row(bits, 24, 20, 80, 16, () => "fl", () => undefined, 2)}
      {row(bits, 24, 20, 80, 16, () => "hot a-flip", (i) => cycle(0.35 * 2 ** (bits - 1 - i), 0), 2)}
      {row(bits, 136, 20, 80, 16, () => "fl", () => undefined, 2)}
      {row(bits, 136, 20, 80, 16, () => "hot a-flip", (i) => cycle(0.5 * 2 ** (bits - 1 - i), 0.2), 2)}
      <line className="ln faint" x1={64} y1={36} x2={96} y2={54} />
      <line className="ln faint" x1={176} y1={36} x2={144} y2={54} />
      <path className="fl lit" d="M84 54 L108 54 L120 66 L132 54 L156 54 L170 100 L70 100 Z" />
      <line className="ln faint" x1={CX} y1={100} x2={CX} y2={110} />
      {row(bits + 1, 54, 112, 132, 18, () => "fl", () => undefined, 2)}
      {row(bits + 1, 54, 112, 132, 18, () => "hot a-flip", (i) => cycle(0.4 * 2 ** (bits - i), 0.1), 2)}
    </>
  );
};

export const sysRippleCarry: MotifDraw = ({ int }) => {
  const adders = int(4, 5);
  const step = 0.5;
  const seconds = adders * step + 1.5;
  const pitch = 212 / adders;
  const adderX = (i: number) => 226 - (i + 1) * pitch + 3;
  return (
    <>
      {range(adders).map((i) => (
        <g key={i}>
          {box(adderX(i), 56, pitch - 6, 38, "fl lit", `box${i}`)}
          {box(adderX(i), 56, pitch - 6, 38, "hot a-infect", `glow${i}`, staggered(i, step, seconds))}
          <line className="ln faint" x1={adderX(i) + (pitch - 6) / 2} y1={26} x2={adderX(i) + (pitch - 6) / 2} y2={56} />
          <line className="ln faint" x1={adderX(i) + (pitch - 6) / 2} y1={94} x2={adderX(i) + (pitch - 6) / 2} y2={118} />
          <circle className="hot a-flip" cx={adderX(i) + (pitch - 6) / 2} cy={124} r={4} style={staggered(i, step, seconds)} />
          {i + 1 < adders && travel([adderX(i), 75], [adderX(i + 1) + pitch - 6, 75], seconds, i * step, 3.5, `carry${i}`)}
        </g>
      ))}
    </>
  );
};

export const sysSram: MotifDraw = () => {
  const seconds = 3;
  return (
    <>
      <line className="ln" x1={34} y1={14} x2={34} y2={136} />
      <line className="ln" x1={206} y1={14} x2={206} y2={136} />
      <line className="ln faint" x1={34} y1={CY} x2={84} y2={CY} />
      <line className="ln faint" x1={156} y1={CY} x2={206} y2={CY} />
      <circle className="ln dash" cx={CX} cy={CY} r={36} />
      <circle className="fl lit" cx={84} cy={CY} r={12} />
      <circle className="fl lit" cx={156} cy={CY} r={12} />
      <g className="a-spin" style={cycle(seconds)}><circle className="hot" cx={CX + 36} cy={CY} r={3.5} /></g>
      <g className="a-spin" style={cycle(seconds, -seconds / 2)}><circle className="hot" cx={CX + 36} cy={CY} r={3.5} /></g>
      <rect className="hot a-blink" x={92} y={122} width={56} height={5} rx={2.5} style={cycle(2.4)} />
    </>
  );
};

export const sysDram: MotifDraw = ({ int, float }) => {
  const columns = int(5, 6);
  const rows = 3;
  const cellWidth = (180 - 4 * (columns - 1)) / columns;
  return (
    <>
      {grid(columns, rows, 30, 24, 180, 96, () => "fl", () => undefined, 4)}
      {range(rows * columns).map((i) => {
        const x = 30 + (i % columns) * (cellWidth + 4);
        const y = 24 + Math.floor(i / columns) * 36 + 22;
        return <rect key={i} className="hot a-bar" x={x + 3} y={y - 18} width={cellWidth - 6} height={18} rx={2} style={{ ...cycle(3, -float(0, 0.4)), opacity: 0.8 }} />;
      })}
      <rect className="ln wide a-scan" x={22} y={12} width={196} height={3} rx={1.5} style={cycle(6)} />
    </>
  );
};

export const sysBus: MotifDraw = ({ int }) => {
  const seconds = 3;
  const sources = [40, 110, 180];
  const from = int(0, 2);
  const to = (from + int(1, 2)) % 3;
  return (
    <>
      <line className="ln wide" x1={20} y1={CY} x2={220} y2={CY} />
      {sources.map((x, i) => (
        <g key={i}>
          {box(x - 20, 20, 40, 22, i === from ? "fl lit" : "fl", `top${i}`)}
          {box(x - 20, 108, 40, 22, i === to ? "fl lit" : "fl", `bottom${i}`)}
          <line className="ln faint" x1={x} y1={42} x2={x} y2={CY} />
          <line className="ln faint" x1={x} y1={CY} x2={x} y2={108} />
        </g>
      ))}
      {travel([sources[from], 44], [sources[from], CY], seconds, 0)}
      {travel([sources[from], CY], [sources[to], CY], seconds, seconds * 0.3)}
      {travel([sources[to], CY], [sources[to], 106], seconds, seconds * 0.6)}
    </>
  );
};

export const sysCpuGpu: MotifDraw = ({ float }) => (
  <>
    <line className="ln dash faint" x1={92} y1={18} x2={92} y2={134} />
    {[[28, 42], [64, 42], [28, 98], [64, 98]].map(([x, y], i) => <circle key={i} className="fl lit a-ping" cx={x + 6} cy={y} r={13} style={cycle(2.4, i * 0.3)} />)}
    {grid(8, 6, 106, 24, 116, 102, () => "fl lit a-blink", () => cycle(float(0.8, 1.8), -float(0, 1.8)), 3)}
  </>
);

// ── Graphics ────────────────────────────────────────────────────────────────

const inside = (point: [number, number], a: [number, number], b: [number, number], c: [number, number]) => {
  const side = (p: [number, number], q: [number, number], r: [number, number]) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  const signs = [side(point, a, b), side(point, b, c), side(point, c, a)];
  return signs.every((value) => value >= 0) || signs.every((value) => value <= 0);
};

export const sysRasterize: MotifDraw = ({ int }) => {
  const columns = 14;
  const rows = 8;
  const corner = (): [number, number] => [int(1, columns - 2) + 0.5, int(1, rows - 2) + 0.5];
  const a = corner();
  const b = corner();
  const c = corner();
  const cellWidth = (200 - 3 * (columns - 1)) / columns;
  const cellHeight = (104 - 3 * (rows - 1)) / rows;
  const toX = (column: number) => 20 + column * (cellWidth + 3);
  const toY = (rowIndex: number) => 22 + rowIndex * (cellHeight + 3);
  return (
    <>
      {grid(columns, rows, 20, 22, 200, 104, () => "fl", () => undefined, 3)}
      {grid(columns, rows, 20, 22, 200, 104, (r, col) => (inside([col + 0.5, r + 0.5], a, b, c) ? "hot a-infect" : undefined), (r, col) => cycle(4.5, r * 0.28 + col * 0.03), 3)}
      <polygon className="ln wide" points={[a, b, c].map(([x, y]) => `${toX(x - 0.5) + cellWidth / 2},${toY(y - 0.5) + cellHeight / 2}`).join(" ")} />
    </>
  );
};

export const sysRayTrace: MotifDraw = ({ int, float }) => {
  const origin: [number, number] = [24, 75];
  const center: [number, number] = [int(140, 160), int(66, 84)];
  const radius = int(28, 36);
  const rays = int(6, 8);
  return (
    <>
      <circle className="fl lit" cx={center[0]} cy={center[1]} r={radius} />
      <circle className="hot" cx={origin[0]} cy={origin[1]} r={5} />
      <circle className="fl a-ping" cx={204} cy={24} r={6} style={cycle(2.4)} />
      {range(rays).map((i) => {
        const angle = -0.55 + (i / (rays - 1)) * 1.1 + float(-0.02, 0.02);
        const direction: [number, number] = [Math.cos(angle), Math.sin(angle)];
        const offset: [number, number] = [origin[0] - center[0], origin[1] - center[1]];
        const projection = offset[0] * direction[0] + offset[1] * direction[1];
        const discriminant = projection ** 2 - (offset[0] ** 2 + offset[1] ** 2 - radius ** 2);
        if (discriminant < 0) {
          const reach = Math.min(210, (W - 8 - origin[0]) / direction[0], (H - TOP - 6 - origin[1]) / Math.max(direction[1], 0.01), (origin[1] - TOP - 6) / Math.max(-direction[1], 0.01));
          const end: [number, number] = [origin[0] + direction[0] * reach, origin[1] + direction[1] * reach];
          return <g key={i}><line className="ln faint" x1={origin[0]} y1={origin[1]} x2={end[0]} y2={end[1]} />{travel(origin, end, 3, i * 0.25, 2.5)}</g>;
        }
        const distance = -projection - Math.sqrt(discriminant);
        const hit: [number, number] = [origin[0] + direction[0] * distance, origin[1] + direction[1] * distance];
        const normal: [number, number] = [(hit[0] - center[0]) / radius, (hit[1] - center[1]) / radius];
        const along = direction[0] * normal[0] + direction[1] * normal[1];
        const bounce: [number, number] = [hit[0] + (direction[0] - 2 * along * normal[0]) * 60, hit[1] + (direction[1] - 2 * along * normal[1]) * 60];
        return (
          <g key={i}>
            <line className="ln faint" x1={origin[0]} y1={origin[1]} x2={hit[0]} y2={hit[1]} />
            <line className="ln dash faint" x1={hit[0]} y1={hit[1]} x2={bounce[0]} y2={bounce[1]} />
            {travel(origin, hit, 3, i * 0.25, 2.5)}
            {travel(hit, bounce, 3, i * 0.25 + 0.9, 2.5, "bounce")}
          </g>
        );
      })}
    </>
  );
};

export const sysShader: MotifDraw = ({ int, float }) => {
  const columns = 12;
  const rows = 7;
  const focus = { x: int(2, columns - 3), y: int(1, rows - 2) };
  const seconds = float(3, 4);
  return (
    <>
      {grid(columns, rows, 18, 20, 204, 108, () => "fl", () => undefined, 3)}
      {/* One band sweeping across the quad replaces a blinking cell each: a single animated element instead of 84. */}
      <rect className="band a-sweepx" x={6} y={18} width={22} height={112} rx={8} style={cycle(seconds)} />
      <circle className="hot a-ping" cx={18 + (focus.x + 0.5) * 17} cy={20 + (focus.y + 0.5) * 15.4} r={4} style={cycle(seconds / 2)} />
    </>
  );
};

export const sysGpuPipeline: MotifDraw = () => {
  const seconds = 5;
  const stageX = (i: number) => 19 + i * 42;
  return (
    <>
      <line className="ln faint" x1={14} y1={CY} x2={226} y2={CY} />
      {range(5).map((i) => (
        <g key={i}>
          {box(stageX(i), 48, 34, 54, "fl", `stage${i}`)}
          {box(stageX(i), 48, 34, 54, "fl lit a-flag", `lit${i}`, cycle(seconds, (i * seconds) / 5))}
        </g>
      ))}
      {[[0, 2], [1, 3], [2, 4]].map(([a, b], i) => <circle key={i} className="hot" cx={stageX(0) + 8 + i * 9} cy={CY + (a - 1) * 8} r={2} />)}
      <polygon className="ln" points={`${stageX(1) + 6},96 ${stageX(1) + 17},56 ${stageX(1) + 28},96`} />
      {row(2, stageX(2) + 6, 56, 22, 38, () => "fl lit", () => undefined, 2)}
      {grid(3, 3, stageX(3) + 6, 56, 22, 38, () => "hot", () => undefined, 2)}
      {box(stageX(4) + 5, 56, 24, 38, "hot")}
      {travel([14, CY], [226, CY], seconds, 0, 3.5)}
    </>
  );
};
