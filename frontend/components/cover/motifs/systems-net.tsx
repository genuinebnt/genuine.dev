import { CX, CY, cycle, range, staggered, vars, type MotifDraw } from "./draw";
import { box, shuttle, stepped, travel } from "./systems-kit";

// ── Networking ──────────────────────────────────────────────────────────────

const LEFT = 40;
const RIGHT = 200;

/** Two endpoints with dashed lifelines; messages are drawn between them by the caller. */
const lifelines = (
  <>
    {box(LEFT - 20, 14, 40, 14, "fl lit", "left")}
    {box(RIGHT - 20, 14, 40, 14, "fl lit", "right")}
    <line className="ln dash" x1={LEFT} y1={30} x2={LEFT} y2={136} />
    <line className="ln dash" x1={RIGHT} y1={30} x2={RIGHT} y2={136} />
  </>
);

export const sysTcpHandshake: MotifDraw = ({ int }) => {
  const seconds = 4.5;
  const top = 38 + int(0, 6);
  const messages: Array<[[number, number], [number, number]]> = [
    [[LEFT, top], [RIGHT, top + 24]],
    [[RIGHT, top + 36], [LEFT, top + 60]],
    [[LEFT, top + 72], [RIGHT, top + 96]],
  ];
  return (
    <>
      {lifelines}
      {messages.map(([from, to], i) => (
        <g key={i}>
          <line className="ln faint" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
          {travel(from, to, seconds, (i * seconds) / 3.4, 3.5)}
        </g>
      ))}
    </>
  );
};

export const sysCongestionControl: MotifDraw = ({ int, float }) => {
  const teeth = int(3, 4);
  const width = 190 / teeth;
  const bottom = 118;
  let path = `M24 ${bottom}`;
  let x = 24;
  let low = bottom - 10;
  for (let i = 0; i < teeth; i++) {
    const peak = 30 + float(0, 24);
    path += ` L${x + width * 0.9} ${peak}`;
    x += width;
    low = (peak + bottom) / 2;
    path += ` L${x} ${low}`;
  }
  return (
    <>
      <path className="ln faint" d="M24 18 V120 H224" />
      <line className="ln dash faint" x1={24} y1={72} x2={224} y2={72} />
      <path className="ln faint" d={path} />
      <path className="trace a-draw" pathLength={1} d={path} style={cycle(5.5)} />
    </>
  );
};

export const sysSlidingWindow: MotifDraw = ({ int }) => {
  const packets = 12;
  const windowSize = int(3, 4);
  const pitch = 212 / packets;
  return (
    <>
      {range(packets).map((i) => box(14 + i * pitch, 58, pitch - 3, 30, i < 2 ? "fl lit" : "fl", i))}
      <g className="a-head" style={{ ...stepped(packets - windowSize + 1, 5), ...vars({ "--dx": `${(packets - windowSize) * pitch}px` }) }}>
        <rect className="ln wide" x={11} y={52} width={windowSize * pitch + 1} height={42} rx={8} />
        {range(windowSize).map((i) => <circle key={i} className="hot" cx={14 + i * pitch + (pitch - 3) / 2} cy={73} r={3} />)}
      </g>
      {shuttle([20, 112], [220, 112], 2.4, 0, 2.5)}
      <line className="ln dash faint" x1={14} y1={112} x2={226} y2={112} />
    </>
  );
};

export const sysTlsHandshake: MotifDraw = () => {
  const seconds = 5;
  const messages: Array<[[number, number], [number, number]]> = [
    [[LEFT, 38], [RIGHT, 52]],
    [[RIGHT, 58], [LEFT, 72]],
    [[LEFT, 78], [RIGHT, 92]],
  ];
  return (
    <>
      {lifelines}
      {messages.map(([from, to], i) => <g key={i}><line className="ln faint" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />{travel(from, to, seconds, i * 0.9, 3.5)}</g>)}
      <rect className="hot a-fadein" x={CX - 12} y={110} width={24} height={18} rx={4} style={cycle(seconds)} />
      <path className="ln wide a-fadein" d={`M${CX - 7} 110 v-6 a7 7 0 0 1 14 0 v6`} style={cycle(seconds)} />
      <line className="trace a-fadein" x1={LEFT} y1={119} x2={CX - 16} y2={119} style={cycle(seconds)} />
      <line className="trace a-fadein" x1={CX + 16} y1={119} x2={RIGHT} y2={119} style={cycle(seconds)} />
    </>
  );
};

export const sysDnsResolution: MotifDraw = ({ int }) => {
  const resolver: [number, number] = [96, CY];
  const servers: Array<[number, number]> = [[198, 30], [214, 75 + int(-4, 4)], [198, 120]];
  const seconds = 1.8;
  return (
    <>
      <circle className="fl lit" cx={26} cy={CY} r={11} />
      <line className="ln faint" x1={37} y1={CY} x2={resolver[0] - 14} y2={CY} />
      {shuttle([40, CY], [resolver[0] - 18, CY], seconds * 2, 0, 3)}
      <circle className="fl lit" cx={resolver[0]} cy={resolver[1]} r={14} />
      {servers.map(([x, y], i) => (
        <g key={i}>
          <line className="ln faint" x1={resolver[0] + 14} y1={resolver[1]} x2={x - 9} y2={y} />
          <circle className="fl" cx={x} cy={y} r={9 - i * 0.5} />
          {shuttle([resolver[0] + 18, resolver[1]], [x - 14, y], seconds, 0.5 + i * 0.6, 3, `ask${i}`)}
        </g>
      ))}
    </>
  );
};

export const sysHttpMultiplexing: MotifDraw = () => {
  const lanes = [34, 75, 116];
  const seconds = 3.6;
  return (
    <>
      {lanes.map((y, i) => (
        <g key={i}>
          <line className="ln faint" x1={14} y1={y} x2={96} y2={CY} />
          {[0, 1].map((frame) => travel([14, y], [100, CY], seconds, i * 0.4 + frame * 1.2, 2.6 + i * 0.5, `lane${i}-${frame}`))}
          {[0, 1].map((frame) => travel([100, CY], [226, CY], seconds, i * 0.4 + frame * 1.2 + 0.9, 2.6 + i * 0.5, `pipe${i}-${frame}`))}
        </g>
      ))}
      {box(100, 62, 126, 26, "fl lit")}
    </>
  );
};

export const sysRouting: MotifDraw = ({ int, float }) => {
  const columns = 5;
  const layers = range(columns).map((column) => {
    const count = int(2, 3);
    return range(count).map((k) => ({ x: 28 + column * 46, y: 24 + ((k + 0.5) * 102) / count + float(-5, 5) }));
  });
  const route = layers.map((layer) => int(0, layer.length - 1));
  const links = layers.slice(0, -1).flatMap((layer, column) =>
    layer.flatMap((from, i) => layers[column + 1].filter((_, j) => i === route[column] && j === route[column + 1] ? false : float(0, 1) < 0.55).map((to) => [from, to] as const)));
  const path = layers.map((layer, column) => layer[route[column]]);
  const d = path.map((point, i) => `${i ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  return (
    <>
      {links.map(([from, to], i) => <line key={i} className="ln faint" x1={from.x} y1={from.y} x2={to.x} y2={to.y} />)}
      <path className="trace a-draw" pathLength={1} d={d} style={cycle(4.5)} />
      {layers.flatMap((layer, column) => layer.map((point, i) => <circle key={`${column}-${i}`} className={route[column] === i ? "fl lit" : "fl"} cx={point.x} cy={point.y} r={7} />))}
      {path.slice(0, -1).map((point, i) => travel([point.x, point.y], [path[i + 1].x, path[i + 1].y], 4.5, i * 0.6, 3, `hop${i}`))}
    </>
  );
};
