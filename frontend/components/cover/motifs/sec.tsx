import { CX, CY, W, cycle, grid, range, row, staggered, vars, type MotifDraw } from "./draw";

const box = (x: number, y: number, width: number, height: number, className = "fl", key?: string | number) => (
  <rect key={key} className={className} x={x} y={y} width={width} height={height} rx={Math.min(6, height / 3)} />
);

// ── Binary exploitation ─────────────────────────────────────────────────────

export const secStackOverflow: MotifDraw = ({ int }) => {
  const buffer = int(5, 8);
  const total = buffer + 2;
  return (
    <>
      {row(total, 20, 56, 200, 34, (i) => (i < buffer ? "fl" : i === buffer ? "fl lit" : "fl dashbox"))}
      {row(total, 20, 56, 200, 34, () => "hot a-infect", (i) => staggered(i, 0.5, total * 0.5 + 2))}
    </>
  );
};

export const secHeapOverflow: MotifDraw = ({ int }) => {
  const dataCells = int(4, 6);
  const total = dataCells * 2 + 2;
  const nextHeader = dataCells + 1;
  return (
    <>
      {row(total, 14, 56, 212, 34, (i) => (i === 0 || i === nextHeader ? "fl lit" : "fl"))}
      {row(total, 14, 56, 212, 34, (i) => (i >= 1 && i <= nextHeader + 1 ? "hot a-infect" : undefined), (i) => staggered(i, 0.4, total * 0.4 + 1.5))}
    </>
  );
};

export const secIntOverflow: MotifDraw = ({ int, secs }) => {
  const bits = int(6, 8);
  return (
    <>
      {box(20, 40, 200, 26)}
      <rect className="hot a-wrap" x={20} y={40} width={200} height={26} rx={6} style={secs(4, 6)} />
      {row(bits, 20, 88, 200, 22, () => "hot a-flip", (i) => cycle(0.35 * 2 ** (bits - 1 - i), 0))}
    </>
  );
};

export const secFormatString: MotifDraw = ({ int }) => {
  const slots = int(5, 7);
  return (
    <>
      {range(3).map((i) => box(18, 36 + i * 28, 62, 18, "fl lit", i))}
      <line className="ln faint" x1={86} y1={CY} x2={140} y2={CY} />
      {grid(1, slots, 140, 20, 80, 110, () => "fl")}
      {grid(1, slots, 140, 20, 80, 110, () => "hot a-infect", (r) => staggered(r, 0.6, slots * 0.6 + 1.5))}
    </>
  );
};

export const secUaf: MotifDraw = ({ secs }) => {
  const timing = secs(5, 5);
  return (
    <>
      {box(110, 42, 100, 66, "fl dashbox")}
      <rect className="fl lit a-fadeout" x={110} y={42} width={100} height={66} rx={10} style={timing} />
      <rect className="hot a-fadein" x={118} y={50} width={84} height={50} rx={8} style={timing} />
      <line className="ln faint" x1={34} y1={75} x2={108} y2={75} />
      <circle className="hot a-blink" cx={34} cy={75} r={6} style={timing} />
    </>
  );
};

export const secRop: MotifDraw = ({ int, float, secs }) => {
  const gadgets = range(int(4, 5)).map((i, _, all) => ({ x: 96 + (i % 2) * 70 + float(0, 14), y: 22 + (i / all.length) * 100 }));
  const path = ["M54 75", ...gadgets.map((g) => `L${g.x + 18} ${g.y + 8}`)].join(" ");
  return (
    <>
      {grid(1, gadgets.length + 1, 22, 20, 40, 110, (r) => (r === 0 ? "fl dashbox" : "fl"))}
      {grid(1, gadgets.length + 1, 22, 20, 40, 110, (r) => (r > 0 ? "hot a-infect" : undefined), (r) => staggered(r, 0.8, gadgets.length * 0.8 + 2))}
      {gadgets.map((g, i) => box(g.x, g.y, 36, 16, "fl lit", i))}
      <path className="trace a-draw" pathLength={1} d={path} style={secs(5, 6)} />
    </>
  );
};

export const secCanary: MotifDraw = ({ int, secs }) => {
  const buffer = int(4, 7);
  const total = buffer + 3;
  return (
    <>
      {row(total, 20, 56, 200, 34, (i) => (i === buffer ? "fl lit" : i > buffer ? "fl dashbox" : "fl"))}
      {row(total, 20, 56, 200, 34, (i) => (i <= buffer ? "hot a-infect" : undefined), (i) => staggered(i, 0.45, buffer * 0.45 + 3))}
      <rect className="band a-flag" x={20 + buffer * (200 / total)} y={46} width={200 / total - 3} height={54} rx={6} style={secs(buffer * 0.45 + 3, buffer * 0.45 + 3)} />
    </>
  );
};

// ── Reversing ───────────────────────────────────────────────────────────────

export const secDisasm: MotifDraw = ({ int }) => {
  const lines = int(6, 8);
  const rowHeight = 112 / lines;
  return (
    <>
      {range(lines).map((i) => (
        <g key={i}>
          {box(20, 20 + i * rowHeight, 28, rowHeight - 4, "fl")}
          {box(56, 20 + i * rowHeight, int(34, 56), rowHeight - 4, "fl lit")}
          {box(122, 20 + i * rowHeight, int(30, 90), rowHeight - 4, "fl")}
        </g>
      ))}
      <rect className="band a-move" x={14} y={18} width={212} height={rowHeight - 1} rx={5} style={{ ...cycle(lines * 0.7, 0), ...vars({ "--dy": `${rowHeight * (lines - 1)}px` }), animationTimingFunction: `steps(${lines - 1})` }} />
    </>
  );
};

export const secCfg: MotifDraw = ({ secs }) => (
  <>
    {box(CX - 28, 14, 56, 20, "fl lit")}
    {box(50, 62, 56, 20, "fl")}
    {box(134, 62, 56, 20, "fl")}
    {box(CX - 28, 114, 56, 20, "fl lit")}
    <path className="ln" d={`M${CX} 34 L78 62 M${CX} 34 L162 62 M78 82 L${CX} 114 M162 82 L${CX} 114`} />
    <path className="trace a-draw" pathLength={1} d={`M${CX} 34 L162 62 M162 82 L${CX} 114`} style={secs(3, 4)} />
  </>
);

function registerFile(columns: number, rows: number, order: number[], special: number[]): MotifDraw {
  return function drawMotif({ secs }) {
    const timing = secs(6, 6);
    return (
      <>
        {grid(columns, rows, 20, 22, 200, 106, (r, c) => (special.includes(r * columns + c) ? "fl lit" : "fl"))}
        {grid(columns, rows, 20, 22, 200, 106, (r, c) => (order.includes(r * columns + c) ? "hot a-infect" : undefined), (r, c) => ({ ...timing, animationDelay: `${order.indexOf(r * columns + c) * 0.55}s` }))}
      </>
    );
  };
}

export const secArmRegs: MotifDraw = registerFile(4, 4, [0, 1, 2, 3], [14, 15]);
export const secX86Regs: MotifDraw = registerFile(2, 8, [14, 12, 10, 2, 9, 11], [0]);

export const secDebugger: MotifDraw = ({ int }) => {
  const lines = int(6, 8);
  const rowHeight = 112 / lines;
  const breakpoints = new Set([int(1, 2), int(3, lines - 2)]);
  return (
    <>
      {range(lines).map((i) => (
        <g key={i}>
          {breakpoints.has(i) && <circle className="hot" cx={22} cy={22 + i * rowHeight + rowHeight / 2 - 2} r={3.5} />}
          {box(32, 20 + i * rowHeight, int(60, 100), rowHeight - 4, "fl")}
        </g>
      ))}
      <rect className="band a-move" x={28} y={18} width={120} height={rowHeight - 1} rx={5} style={{ ...cycle(lines * 0.8, 0), ...vars({ "--dy": `${rowHeight * (lines - 1)}px` }), animationTimingFunction: `steps(${lines - 1})` }} />
      {grid(1, 4, 176, 22, 44, 106, () => "fl lit")}
      {grid(1, 4, 176, 22, 44, 106, (r) => (r % 2 === 0 ? "hot a-flag" : undefined), (r) => staggered(r, 1.1, lines * 0.8))}
    </>
  );
};

// ── Cryptography ────────────────────────────────────────────────────────────

function parties(leftKey: string, rightKey: string): MotifDraw {
  return function drawMotif({ secs }) {
    const timing = secs(3.2, 3.2);
    return (
      <>
        {box(16, 52, 52, 46, "fl")}
        {box(172, 52, 52, 46, "fl")}
        <circle className={leftKey} cx={42} cy={36} r={9} />
        <circle className={rightKey} cx={198} cy={36} r={9} />
        <line className="ln dash" x1={52} y1={36} x2={188} y2={36} />
        <rect className="hot a-hop" x={72} y={68} width={20} height={14} rx={4} style={{ ...timing, ...vars({ "--dx": "76px" }) }} />
      </>
    );
  };
}

export const secSymmetric: MotifDraw = parties("hot", "hot");
export const secAsymmetric: MotifDraw = parties("ln wide", "hot");

export const secHash: MotifDraw = ({ int, secs }) => (
  <>
    {range(3).map((i) => <rect key={i} className="fl lit a-appear" x={18} y={34 + i * 30} width={int(30, 70)} height={14} rx={4} style={cycle(6, i * 2)} />)}
    <path className="ln faint" d="M100 30 L128 62 L128 88 L100 120" />
    {row(8, 140, 56, 80, 38, () => "hot a-flip", () => secs(0.5, 1.4))}
  </>
);

// ── Web ─────────────────────────────────────────────────────────────────────

export const secXss: MotifDraw = ({ secs }) => (
  <>
    {box(20, 14, 200, 122, "fl")}
    {box(30, 22, 180, 12, "fl lit")}
    {range(4).map((i) => box(30, 48 + i * 20, 130 - (i % 2) * 40, 10, "fl", i))}
    <rect className="band a-flag" x={20} y={14} width={200} height={122} rx={10} style={cycle(4, 0)} />
    <rect className="hot a-move" x={34} y={25} width={26} height={6} rx={3} style={{ ...secs(4, 4), ...vars({ "--dx": "110px", "--dy": "62px" }) }} />
  </>
);

export const secSqli: MotifDraw = ({ int, secs }) => (
  <>
    {box(20, 20, 70, 16, "fl lit")}
    <rect className="hot a-appear" x={96} y={20} width={14} height={16} rx={4} style={secs(5, 5)} />
    {box(116, 20, int(60, 100), 16, "fl dashbox")}
    {grid(1, 5, 20, 52, 200, 80, () => "fl")}
    {grid(1, 5, 20, 52, 200, 80, () => "hot a-infect", (r) => staggered(r, 0.35, 5))}
  </>
);

// ── Forensics ───────────────────────────────────────────────────────────────

export const secPcap: MotifDraw = ({ int, secs }) => {
  const lanes = 5;
  const picked = int(1, 3);
  return (
    <>
      {range(lanes).map((lane) =>
        range(int(4, 7)).map((i) => <rect key={`${lane}-${i}`} className={lane === picked ? "hot" : "fl"} x={20 + i * 30 + int(0, 12)} y={22 + lane * 22} width={int(8, 22)} height={12} rx={3} />),
      )}
      <rect className="band a-sweepx" x={14} y={14} width={4} height={122} style={secs(4, 6)} />
    </>
  );
};

// ── Recon and defence ───────────────────────────────────────────────────────

export const secScan: MotifDraw = ({ int, secs }) => {
  const cols = int(8, 12);
  const rows = int(4, 6);
  const flagged = new Set(range(int(2, 4)).map(() => int(0, cols * rows - 1)));
  return (
    <>
      {grid(cols, rows, 20, 20, 200, 110, (r, c) => (flagged.has(r * cols + c) ? "hot a-flag" : "fl"), (r, c) => (flagged.has(r * cols + c) ? secs(2.4, 4) : undefined))}
      <rect className="band a-scan" x={0} y={0} width={W} height={36} style={secs(2.6, 4.2)} />
    </>
  );
};
