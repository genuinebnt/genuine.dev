import { CX, CY, cycle, grid, range, row, staggered, vars, type MotifDraw } from "./draw";
import { box, shuffled, shuttle, stepped, travel, turn } from "./systems-kit";

// ── Operating systems ───────────────────────────────────────────────────────

export const sysScheduler: MotifDraw = ({ int }) => {
  const lanes = int(3, 4);
  const seconds = lanes * 1.4;
  const pitch = 104 / lanes;
  return (
    <>
      {range(lanes).map((i) => (
        <g key={i}>
          {box(18, 22 + i * pitch, 110, pitch - 8)}
          {box(18, 22 + i * pitch, 110, pitch - 8, "fl lit a-flag", `lit${i}`, turn(i, seconds))}
          <line className="ln faint" x1={128} y1={22 + i * pitch + (pitch - 8) / 2} x2={168} y2={CY} />
        </g>
      ))}
      {box(168, 45, 52, 60, "fl lit")}
      <circle className="hot a-pulse" cx={194} cy={CY} r={7} style={cycle(seconds / lanes)} />
    </>
  );
};

export const sysPaging: MotifDraw = ({ int }) => {
  const pages = 5;
  const frames = shuffled(9, int);
  const onDisk = int(0, pages - 1);
  const pageY = (i: number) => 22 + i * 24;
  const frameCenter = (frame: number): [number, number] => [150 + (frame % 3) * 25 + 11, 24 + Math.floor(frame / 3) * 33 + 15];
  return (
    <>
      {range(pages).map((i) => box(20, pageY(i), 44, 16, "fl lit", i))}
      {grid(3, 3, 150, 24, 72, 96)}
      {range(pages).map((i) => {
        const [x, y] = frameCenter(frames[i]);
        const from: [number, number] = [64, pageY(i) + 8];
        return i === onDisk ? (
          <line key={i} className="ln dash faint" x1={from[0]} y1={from[1]} x2={110} y2={from[1]} />
        ) : (
          <g key={i}>
            <line className="ln faint" x1={from[0]} y1={from[1]} x2={x} y2={y} />
            {travel(from, [x, y], 3.2, i * 0.55, 3, "dot")}
            <circle className="hot" cx={x} cy={y} r={3} />
          </g>
        );
      })}
    </>
  );
};

export const sysPageWalk: MotifDraw = ({ int }) => {
  const width = 38;
  const gap = 22;
  const tables = 3;
  const left = 11;
  const entryY = range(tables).map(() => 30 + int(0, 3) * 24);
  const seconds = 4;
  return (
    <>
      {range(tables).map((level) => (
        <g key={level}>
          {grid(1, 4, left + level * (width + gap), 26, width, 100, (r) => (r === (entryY[level] - 30) / 24 ? "fl lit" : "fl"))}
        </g>
      ))}
      {box(left + tables * (width + gap), 50, width, 50, "fl lit")}
      {range(tables).map((level) => {
        const x = left + level * (width + gap) + width;
        const nextY = level + 1 < tables ? entryY[level + 1] + 11 : CY;
        return travel([x - 4, entryY[level] + 11], [x + gap, nextY], seconds, level * 0.9, 3, level);
      })}
    </>
  );
};

export const sysInterrupt: MotifDraw = ({ int }) => {
  const cells = int(8, 10);
  const seconds = 3.6;
  const cell = (200 - 3 * (cells - 1)) / cells;
  // The handler takes exactly the second cell's place, straight under the device.
  const handler = 20 + cell + 3;
  const centre = handler + cell / 2;
  return (
    <>
      {box(centre - 24, 20, 48, 24)}
      <circle className="hot a-ping" cx={centre} cy={32} r={5} style={cycle(seconds)} />
      {travel([centre, 46], [centre, 80], seconds, 0, 3.5)}
      {row(cells, 20, 84, 200, 34, () => "fl lit")}
      <rect className="hot a-appear" x={handler} y={84} width={cell} height={34} rx={4} style={cycle(seconds, 0.7)} />
    </>
  );
};

export const sysSyscall: MotifDraw = ({ int }) => {
  const kernelRows = int(3, 4);
  const seconds = 3;
  const pitch = 108 / kernelRows;
  return (
    <>
      <line className="ln dash" x1={CX} y1={14} x2={CX} y2={136} />
      {box(24, 52, 58, 46, "fl lit")}
      {range(kernelRows).map((i) => (
        <g key={i}>
          {box(150, 20 + i * pitch, 70, pitch - 8)}
          {box(150, 20 + i * pitch, 70, pitch - 8, "fl lit a-flag", `lit${i}`, turn(i, seconds))}
        </g>
      ))}
      {range(kernelRows).map((i) => <line key={`path${i}`} className="ln faint" x1={82} y1={75} x2={150} y2={20 + i * pitch + (pitch - 8) / 2} />)}
      <rect className="gate" x={CX - 3} y={CY - 12} width={6} height={24} rx={2} />
      {shuttle([86, 75], [146, 75], seconds)}
    </>
  );
};

export const sysMalloc: MotifDraw = ({ int, float }) => {
  const cells = 12;
  const used = range(cells).map(() => float(0, 1) < 0.55);
  let run = used.findIndex((_, i) => i < cells - 1 && !used[i] && !used[i + 1]);
  if (run < 0) {
    run = int(2, cells - 3);
    used[run] = false;
    used[run + 1] = false;
  }
  const pitch = 212 / cells;
  return (
    <>
      {row(cells, 14, 62, 212, 30, (i) => (used[i] ? "fl lit" : "fl"), () => undefined, 2)}
      <circle className="hot a-head" cx={14 + pitch / 2} cy={104} r={3.5} style={{ ...stepped(cells, 4.8), ...vars({ "--dx": `${(cells - 1) * pitch}px` }) }} />
      <rect className="hot a-flag" x={14 + run * pitch} y={62} width={pitch * 2 - 2} height={30} rx={5} style={cycle(4.8)} />
      {travel([14 + run * pitch + pitch, 24], [14 + run * pitch + pitch, 58], 4.8, 0, 4)}
    </>
  );
};

export const sysFork: MotifDraw = () => {
  const nodes: Array<[number, number, number]> = [[40, 75, 0], [100, 48, 1], [100, 102, 1], [170, 28, 2], [170, 64, 2], [170, 88, 2], [170, 122, 2]];
  const edges: Array<[number, number]> = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];
  const seconds = 5;
  return (
    <>
      {edges.map(([from, to]) => (
        <line key={`${from}-${to}`} className="trace a-draw" pathLength={1} x1={nodes[from][0]} y1={nodes[from][1]} x2={nodes[to][0]} y2={nodes[to][1]} style={cycle(seconds, nodes[to][2] * 0.6)} />
      ))}
      {nodes.map(([x, y, depth], i) => (depth === 0 ? <circle key={i} className="hot" cx={x} cy={y} r={7} /> : <circle key={i} className="fl lit a-fadein" cx={x} cy={y} r={7} style={cycle(seconds, depth * 0.6)} />))}
    </>
  );
};

export const sysDeadlock: MotifDraw = () => {
  const corners: Array<[number, number]> = [[80, 40], [160, 40], [160, 110], [80, 110]];
  const seconds = 4;
  return (
    <>
      {corners.map(([x, y], i) => {
        const [nextX, nextY] = corners[(i + 1) % 4];
        return (
          <g key={i}>
            <line className={i % 2 ? "ln" : "ln dash"} x1={x} y1={y} x2={nextX} y2={nextY} />
            {travel([x, y], [nextX, nextY], seconds, i * (seconds / 4), 3)}
          </g>
        );
      })}
      {corners.map(([x, y], i) => (i % 2 === 0 ? <circle key={i} className="fl lit a-blink" cx={x} cy={y} r={11} style={cycle(2.4, i * 0.3)} /> : box(x - 10, y - 10, 20, 20, "fl lit", i)))}
    </>
  );
};

export const sysMutex: MotifDraw = ({ int }) => {
  const threads = int(3, 4);
  const seconds = threads * 1.3;
  const pitch = 108 / threads;
  const threadY = (i: number) => 22 + i * pitch + pitch / 2 - 4;
  return (
    <>
      {box(150, 38, 58, 74, "fl lit")}
      <rect className="gate" x={118} y={CY - 14} width={8} height={28} rx={3} />
      {range(threads).map((i) => (
        <g key={i}>
          <circle className="fl" cx={36} cy={threadY(i)} r={9} />
          <line className="ln faint" x1={46} y1={threadY(i)} x2={150} y2={CY} />
          <line className="trace a-flag" x1={46} y1={threadY(i)} x2={150} y2={CY} style={turn(i, seconds)} />
          <circle className="hot a-flag" cx={36} cy={threadY(i)} r={5} style={turn(i, seconds)} />
        </g>
      ))}
    </>
  );
};

export const sysProducerConsumer: MotifDraw = ({ int }) => {
  const slots = int(5, 7);
  const step = 0.45;
  const seconds = slots * step + 2;
  return (
    <>
      {box(14, 52, 34, 46, "fl lit")}
      {box(192, 52, 34, 46, "fl lit")}
      {row(slots, 62, 58, 116, 34)}
      {row(slots, 62, 58, 116, 34, () => "fl lit a-infect", (i) => staggered(i, step, seconds))}
      {travel([50, 75], [70, 75], seconds / 3, 0, 3.5, "in")}
      {travel([172, 75], [190, 75], seconds / 3, 0.4, 3.5, "out")}
    </>
  );
};

// ── Computer architecture ───────────────────────────────────────────────────

export const sysPipeline: MotifDraw = ({ int }) => {
  const stages = 5;
  const instructions = int(3, 4);
  const seconds = 4.5;
  const steps = stages + instructions - 1;
  return (
    <>
      {grid(stages, instructions, 20, 32, 200, 86)}
      {grid(stages, instructions, 20, 32, 200, 86, () => "fl lit a-flag", (r, c) => cycle(seconds, ((r + c) * seconds) / steps))}
    </>
  );
};

export const sysCacheLevels: MotifDraw = () => {
  const levels = [{ x: 44, width: 20, height: 30 }, { x: 68, width: 30, height: 46 }, { x: 102, width: 44, height: 66 }, { x: 150, width: 74, height: 92 }];
  return (
    <>
      <circle className="hot" cx={24} cy={CY} r={10} />
      {levels.map((level, i) => box(level.x, CY - level.height / 2, level.width, level.height, i === 0 ? "fl lit" : "fl", i))}
      {levels.map((level, i) => travel([34, CY + (i - 1.5) * 3], [level.x + level.width / 2, CY + (i - 1.5) * 3], 1 + i * 1.1, i * 0.3, 2.8, `dot${i}`))}
    </>
  );
};

export const sysCacheSets: MotifDraw = ({ int, secs }) => {
  const sets = 4;
  const ways = int(3, 4);
  const filled = range(int(6, 9)).map(() => [int(0, sets - 1), int(0, ways - 1)]);
  return (
    <>
      {grid(ways, sets, 40, 22, 160, 106)}
      {filled.map(([set, way], i) => {
        const cellWidth = (160 - 3 * (ways - 1)) / ways;
        const cellHeight = (106 - 3 * (sets - 1)) / sets;
        return <rect key={i} className="fl lit a-infect" x={40 + way * (cellWidth + 3)} y={22 + set * (cellHeight + 3)} width={cellWidth} height={cellHeight} rx={cellHeight / 3} style={secs(2.5, 5)} />;
      })}
      <rect className="ln wide a-move" x={34} y={19} width={172} height={29} rx={6} style={{ ...stepped(sets, 5), ...vars({ "--dy": "105px" }) }} />
    </>
  );
};

export const sysBranchPredict: MotifDraw = ({ int, float }) => {
  const states = 4;
  const pitch = 212 / states;
  const history = range(10).map(() => float(0, 1) < 0.7);
  return (
    <>
      {row(states, 14, 58, 212, 34, (i) => (i < 2 ? "fl" : "fl lit"), () => undefined, 6)}
      {range(states - 1).map((i) => <path key={i} className="ln faint" d={`M${14 + i * pitch + pitch / 2} 54 Q${14 + i * pitch + pitch} 40 ${14 + (i + 1) * pitch + pitch / 2} 54`} />)}
      <circle className="hot a-head" cx={14 + pitch / 2} cy={46} r={4} style={{ ...stepped(states, int(3, 5)), ...vars({ "--dx": `${(states - 1) * pitch}px` }) }} />
      {row(history.length, 14, 108, 212, 14, (i) => (history[i] ? "fl lit" : "fl dashbox"), () => undefined, 4)}
      <rect className="ln wide a-head" x={12} y={105} width={20} height={20} rx={5} style={{ ...stepped(history.length, 6), ...vars({ "--dx": `${(history.length - 1) * (212 / history.length)}px` }) }} />
    </>
  );
};

export const sysOutOfOrder: MotifDraw = ({ int }) => {
  const rows = 4;
  const seconds = 4.8;
  const order = shuffled(rows, int);
  const rowY = (i: number) => 22 + i * 28;
  return (
    <>
      {range(rows).map((i) => (
        <g key={i}>
          {box(20, rowY(i), 54, 22)}
          {box(92, rowY(i), 56, 22)}
          {box(166, rowY(i), 54, 22)}
          <rect className="fl lit a-flag" x={92} y={rowY(i)} width={56} height={22} rx={6} style={turn(order[i], seconds)} />
          <rect className="hot a-flag" x={166} y={rowY(i)} width={54} height={22} rx={6} style={cycle(seconds, (i * seconds) / 4 + seconds / 4)} />
          <line className="ln faint" x1={74} y1={rowY(i) + 11} x2={92} y2={rowY(order[i]) + 11} />
          <line className="ln faint" x1={148} y1={rowY(i) + 11} x2={166} y2={rowY(i) + 11} />
        </g>
      ))}
    </>
  );
};

export const sysSimd: MotifDraw = () => {
  const seconds = 3.2;
  return (
    <>
      {row(4, 40, 28, 170, 28)}
      {row(4, 40, 28, 170, 28, () => "fl lit a-flag", (i) => turn(i, seconds))}
      <circle className="hot" cx={22} cy={42} r={4} />
      {row(4, 40, 86, 170, 28)}
      {row(4, 40, 86, 170, 28, () => "fl lit a-flag", () => cycle(seconds, 0))}
      <circle className="hot a-pulse" cx={22} cy={100} r={4} style={cycle(seconds)} />
      <line className="ln dash faint" x1={14} y1={CY} x2={226} y2={CY} />
    </>
  );
};
