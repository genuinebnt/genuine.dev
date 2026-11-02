import { CX, CY, W, cycle, range, vars, type MotifDraw } from "./draw";

const around = (index: number, count: number, rx: number, ry: number, turn = 0) => {
  const angle = (index / count) * Math.PI * 2 + turn;
  return { x: CX + Math.cos(angle) * rx, y: CY + Math.sin(angle) * ry };
};

export const distOrbit: MotifDraw = ({ int, float, secs }) => {
  const radius = int(40, 58);
  const nodes = range(int(4, 7)).map((i, _, all) => ({ ...around(i, all.length, radius, radius * 0.8, float(-0.2, 0.2)), style: secs(1.6, 3) }));
  return (
    <>
      <ellipse className="ln dash" cx={CX} cy={CY} rx={radius} ry={radius * 0.8} />
      {nodes.map((node, i) => (
        <g key={i}>
          <line className="ln faint" x1={CX} y1={CY} x2={node.x} y2={node.y} />
          <circle className="fl a-ping" cx={node.x} cy={node.y} r={5} style={node.style} />
        </g>
      ))}
      <circle className="hot" cx={CX} cy={CY} r={4} />
      <g className="a-spin" style={secs(8, 18)}><circle className="hot" cx={CX + radius} cy={CY} r={3} /></g>
    </>
  );
};

export const distRaft: MotifDraw = ({ int, float }) => {
  const followers = int(4, 6);
  const turn = float(0, 1);
  return (
    <>
      {range(2).map((i) => <circle key={i} className="ln a-ripple" cx={CX} cy={CY} r={14} style={cycle(2.4, i * 1.2)} />)}
      {range(followers).map((i) => {
        const { x, y } = around(i, followers, 78, 50, turn);
        return (
          <g key={i}>
            <line className="ln faint" x1={CX} y1={CY} x2={x} y2={y} />
            <circle className="fl a-blink" cx={x} cy={y} r={7} style={cycle(2.4, 0.5 + i * 0.05)} />
          </g>
        );
      })}
      <circle className="hot" cx={CX} cy={CY} r={9} />
    </>
  );
};

export const distShard: MotifDraw = ({ int, secs }) => {
  const parts = int(3, 6);
  const gap = 200 / parts;
  return (
    <>
      {range(parts).map((i) => <rect key={i} className="fl" x={20 + i * gap + 3} y={98} width={gap - 6} height={30} rx={6} />)}
      {range(int(5, 9)).map((i) => {
        const target = int(0, parts - 1);
        const x = int(30, 210);
        return <circle key={i} className="hot a-hop" cx={x} cy={22} r={3.5} style={{ ...secs(2, 3.6), ...vars({ "--dx": `${20 + target * gap + gap / 2 - x}px`, "--dy": "92px" }) }} />;
      })}
    </>
  );
};

export const distPartition: MotifDraw = ({ int, secs }) => {
  const cluster = (originX: number) => range(3).map((i) => ({ x: originX + (i % 2) * 34, y: 40 + i * 32 }));
  const left = cluster(34);
  const right = cluster(170);
  return (
    <>
      <line className="ln dash a-blink" x1={CX} y1={14} x2={CX} y2={136} style={secs(1.6, 2.4)} />
      {[left, right].map((nodes, side) => (
        <g key={side}>
          {nodes.map((node, i) => <circle key={i} className="fl lit" cx={node.x} cy={node.y} r={7} />)}
          <line className="ln faint" x1={nodes[0].x} y1={nodes[0].y} x2={nodes[1].x} y2={nodes[1].y} />
          <line className="ln faint" x1={nodes[1].x} y1={nodes[1].y} x2={nodes[2].x} y2={nodes[2].y} />
          <circle className="hot a-move" cx={nodes[0].x} cy={nodes[0].y} r={3} style={{ ...secs(1.4, 2.6), ...vars({ "--dx": `${nodes[1].x - nodes[0].x}px`, "--dy": `${nodes[2].y - nodes[0].y}px` }) }} />
        </g>
      ))}
      <circle className="hot a-move" cx={left[1].x + 12} cy={CY} r={3.5} style={{ ...secs(1.8, 2.8), ...vars({ "--dx": `${CX - left[1].x - 22}px` }) }} />
    </>
  );
};

export const distClocks: MotifDraw = ({ int, secs }) => {
  const lanes = int(3, 4);
  const laneY = (lane: number) => 30 + lane * (90 / (lanes - 1));
  return (
    <>
      {range(lanes).map((lane) => (
        <g key={lane}>
          <line className="ln faint" x1={14} y1={laneY(lane)} x2={W - 14} y2={laneY(lane)} />
          {range(int(2, 4)).map((i) => <circle key={i} className="fl lit" cx={int(30, 210)} cy={laneY(lane)} r={4.5} />)}
        </g>
      ))}
      {range(lanes - 1).map((lane) => {
        const x = int(40, 150);
        return <line key={lane} className="trace a-draw" pathLength={1} x1={x} y1={laneY(lane)} x2={x + int(20, 50)} y2={laneY(lane + 1)} style={{ ...secs(3, 5), animationDelay: `${lane * 0.8}s` }} />;
      })}
      <rect className="band a-sweepx" x={14} y={14} width={3} height={122} style={secs(4, 7)} />
    </>
  );
};

export const distGossip: MotifDraw = ({ int, float, secs }) => {
  const total = int(9, 13);
  const points = range(total).map(() => ({ x: float(24, 216), y: float(22, 128) }));
  const origin = points[0];
  const cycleStyle = secs(6, 8);
  return (
    <>
      {points.map((a, i) => points.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 62).map((b, j) => <line key={`${i}-${j}`} className="ln faint" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />))}
      {points.map((p, i) => <circle key={i} className="hot a-infect" cx={p.x} cy={p.y} r={4.5} style={{ ...cycleStyle, animationDelay: `${(Math.hypot(p.x - origin.x, p.y - origin.y) / 160) * 3}s` }} />)}
    </>
  );
};

export const distReplica: MotifDraw = ({ int, secs }) => {
  const replicas = int(2, 4);
  const rowHeight = 96 / (replicas + 1);
  return (
    <>
      <rect className="fl lit" x={20} y={26} width={200} height={rowHeight - 8} rx={6} />
      {range(replicas).map((i) => <rect key={i} className="hot a-grow" x={20} y={26 + (i + 1) * rowHeight} width={200 * (0.9 - i * 0.1)} height={rowHeight - 8} rx={6} style={{ ...secs(3, 5), animationDelay: `${i * 0.4}s`, opacity: 0.85 }} />)}
    </>
  );
};

export const distQuorum: MotifDraw = ({ int, secs }) => {
  const voters = int(5, 7);
  const gap = 200 / voters;
  const majority = Math.floor(voters / 2) + 1;
  return (
    <>
      {range(voters).map((i) => <circle key={i} className={i < majority ? "hot a-infect" : "fl"} cx={20 + i * gap + gap / 2} cy={52} r={9} style={i < majority ? { ...cycle(5, 0), animationDelay: `${i * 0.5}s` } : undefined} />)}
      <rect className="fl" x={20} y={104} width={200} height={10} rx={5} />
      <rect className="hot a-grow" x={20} y={104} width={(200 * majority) / voters} height={10} rx={5} style={{ ...secs(5, 5), animationTimingFunction: `steps(${majority})` }} />
    </>
  );
};

export const distMesh: MotifDraw = ({ int, secs }) => {
  const cols = int(7, 10);
  const rows = int(4, 5);
  const gapX = 200 / (cols - 1);
  const gapY = 100 / (rows - 1);
  const origin = { c: int(0, cols - 1), r: int(0, rows - 1) };
  const pulse = secs(2.4, 3.6);
  return range(cols * rows).map((i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    return (
      <g key={i}>
        {c < cols - 1 && (i + r) % 3 !== 0 && <line className="ln faint" x1={20 + c * gapX} y1={25 + r * gapY} x2={20 + (c + 1) * gapX} y2={25 + r * gapY} />}
        {r < rows - 1 && (i + c) % 2 === 0 && <line className="ln faint" x1={20 + c * gapX} y1={25 + r * gapY} x2={20 + c * gapX} y2={25 + (r + 1) * gapY} />}
        <circle className="hot a-pulse" cx={20 + c * gapX} cy={25 + r * gapY} r={3.2} style={{ ...pulse, animationDelay: `${Math.hypot(c - origin.c, r - origin.r) * 0.18}s` }} />
      </g>
    );
  });
};

