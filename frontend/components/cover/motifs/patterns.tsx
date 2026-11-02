import { CX, CY, cycle, grid, range, vars, type MotifDraw } from "./draw";
import { at, box, leg, over, slotsFrom, type Point, type SlotAnimation } from "./slots";
import { Script, staysFrom } from "./script";

const around = (index: number, count: number, rx: number, ry: number, turn = 0): Point => {
  const angle = (index / count) * Math.PI * 2 + turn;
  return [CX + Math.cos(angle) * rx, CY + Math.sin(angle) * ry];
};

/** A rounded rectangle that lights only during the given slots. */
const glowRect = (slots: number[], seconds: number, x: number, y: number, width: number, height: number, look = "fl lit", radius = 6) =>
  over("on", slots, seconds, (a, slot) => <rect key={slot} className={`${look} ${a.className}`} style={a.style} x={x} y={y} width={width} height={height} rx={radius} />);

// ── Design patterns ─────────────────────────────────────────────────────────

export const patObserver: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const observers = int(3, 6);
  const turn = float(0, 1);
  return (
    <>
      {range(observers).map((i) => {
        const [x, y] = around(i, observers, 82, 46, turn);
        return (
          <g key={i}>
            <line className="ln faint" x1={CX} y1={CY} x2={x} y2={y} />
            <circle className="fl" cx={x} cy={y} r={8} />
            {over("on", [1, 4], seconds, (a, slot) => <circle key={slot} className={`fl lit ${a.className}`} style={a.style} cx={x} cy={y} r={8} />)}
            {leg(0, [CX, CY], [x, y], seconds, "hot", 3, "first")}
            {leg(3, [CX, CY], [x, y], seconds, "hot", 3, "second")}
          </g>
        );
      })}
      <circle className="hot" cx={CX} cy={CY} r={9} />
      {over("on", [0, 3], seconds, (a, slot) => <circle key={slot} className={`ln wide ${a.className}`} style={a.style} cx={CX} cy={CY} r={15} />)}
    </>
  );
};

export const patStrategy: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const cardY = [20, 56, 92];
  const glyph = (kind: number, y: number) => {
    if (kind === 0) return <path className="ln" d={`M160 ${y + 22} L176 ${y + 8} L192 ${y + 22} L208 ${y + 8}`} />;
    if (kind === 1) return <path className="ln" d={`M160 ${y + 24} h14 v-8 h14 v-8 h14 v-6`} />;
    return <>{range(4).map((d) => <circle key={d} className="hot" cx={164 + d * 14} cy={y + 15} r={3} />)}</>;
  };
  return (
    <>
      {box(14, 44, 64, 62, "fl lit")}
      {box(58, 68, 28, 14, "fl")}
      {cardY.map((y, kind) => (
        <g key={kind}>
          {box(148, y, 74, 30, "fl")}
          {glyph(kind, y)}
          {glowRect([kind * 2, kind * 2 + 1], seconds, 148, y, 74, 30)}
          {over("on", [kind * 2, kind * 2 + 1], seconds, (a, slot) => <path key={slot} className={`trace ${a.className}`} style={a.style} d={`M86 75 L148 ${y + 15}`} />)}
        </g>
      ))}
    </>
  );
};

export const patFactory: MotifDraw = ({ int, float }) => {
  const seconds = float(4, 7);
  const items = int(3, 5);
  const shape = (kind: number) => {
    if (kind === 0) return <circle className="fl lit" cx={104} cy={CY} r={9} />;
    if (kind === 1) return <rect className="fl lit" x={95} y={CY - 9} width={18} height={18} rx={3} />;
    return <path className="fl lit" d={`M104 ${CY - 11} L115 ${CY} L104 ${CY + 11} L93 ${CY}`} />;
  };
  return (
    <>
      <line className="ln faint" x1={84} y1={CY} x2={228} y2={CY} />
      {box(14, CY - 34, 70, 68, "fl")}
      <rect className="fl lit a-blink" style={cycle(seconds / items)} x={26} y={CY - 22} width={46} height={44} rx={8} />
      {range(items).map((i) => (
        <g key={i} className="a-hop" style={{ ...cycle(seconds, (i * seconds) / items), ...vars({ "--dx": "120px", "--dy": "0px" }) }}>
          {shape(i % 3)}
        </g>
      ))}
    </>
  );
};

export const patDecorator: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const layers = [
    { x: 25, y: 22, width: 190, height: 106 },
    { x: 50, y: 38, width: 140, height: 74 },
    { x: 75, y: 54, width: 90, height: 42 },
  ];
  const inbound = [10, 38, 62, 88];
  const outbound = [152, 178, 202, 230];
  return (
    <>
      {layers.map((layer, i) => <rect key={i} className="fl" x={layer.x} y={layer.y} width={layer.width} height={layer.height} rx={14 - i * 3} />)}
      {layers.map((layer, i) => over("on", [i, 5 - i], seconds, (a, slot) => <rect key={`${i}${slot}`} className={`trace ${a.className}`} style={a.style} x={layer.x} y={layer.y} width={layer.width} height={layer.height} rx={14 - i * 3} />))}
      <rect className="hot" x={105} y={CY - 10} width={30} height={20} rx={6} />
      {range(3).map((i) => leg(i, [inbound[i], CY], [inbound[i + 1], CY], seconds, "hot", 3, `in${i}`))}
      {range(3).map((i) => leg(3 + i, [i === 0 ? 135 : outbound[i - 1], CY], [outbound[i], CY], seconds, "fl lit", 4, `out${i}`))}
    </>
  );
};

export const patAdapter: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  return (
    <>
      <line className="ln faint" x1={50} y1={CY} x2={190} y2={CY} />
      {box(14, CY - 26, 38, 52, "fl")}
      {box(100, CY - 26, 40, 52, "fl lit")}
      {box(188, CY - 26, 38, 52, "fl")}
      {glowRect([1, 3, 5], seconds, 100, CY - 26, 40, 52, "hot", 10)}
      {[0, 2, 4].map((slot) => leg(slot, [54, CY], [98, CY], seconds, "fl lit", 5, `plug${slot}`))}
      {[1, 3, 5].map((slot) => <rect key={slot} className={`hot ${at("leg", slot, seconds).className}`} style={{ ...cycle(seconds), ...vars({ "--dx": "46px", "--dy": "0px" }) }} x={142} y={CY - 4} width={8} height={8} rx={2} />)}
    </>
  );
};

export const patStateMachine: MotifDraw = ({ pick, float }) => {
  const seconds = float(6, 9);
  const states = pick([3, 6]);
  const place = (index: number) => around(index, states, 64, 38, -Math.PI / 2);
  return (
    <>
      {range(states).map((i) => {
        const [x, y] = place(i);
        const [nextX, nextY] = place((i + 1) % states);
        return (
          <g key={i}>
            <line className="ln faint" x1={x} y1={y} x2={nextX} y2={nextY} />
            <circle className="fl" cx={x} cy={y} r={11} />
            {over("on", range(6).filter((slot) => slot % states === i), seconds, (a, slot) => <circle key={slot} className={`fl lit ${a.className}`} style={a.style} cx={x} cy={y} r={11} />)}
          </g>
        );
      })}
      {range(6).map((slot) => leg(slot, place(slot % states), place((slot + 1) % states), seconds, "hot", 4, slot))}
    </>
  );
};

export const patChain: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const handlers = int(3, 5);
  const handledBy = int(1, handlers - 1);
  const xs = range(handlers).map((i) => 30 + (i * 180) / (handlers - 1));
  return (
    <>
      <line className="ln faint" x1={10} y1={CY} x2={230} y2={CY} />
      {xs.map((x, i) => box(x - 14, CY - 20, 28, 40, i === handledBy ? "fl lit" : "fl", i))}
      {range(handledBy + 1).map((i) => leg(i, [i === 0 ? 10 : xs[i - 1], CY], [xs[i], CY], seconds, "hot", 3, i))}
      {leg(handledBy + 1, [xs[handledBy], CY + 20], [xs[handledBy], 126], seconds, "fl lit", 4, "answer")}
      {glowRect(slotsFrom(handledBy + 1, 5), seconds, xs[handledBy] - 14, CY - 20, 28, 40, "hot", 8)}
    </>
  );
};

export const patBuilder: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const parts = [[132, 24, 38, 26], [176, 24, 38, 26], [132, 56, 82, 20], [132, 82, 38, 26], [176, 82, 38, 26]].map(([x, y, w, h]) => [x + int(-2, 2), y, w, h]);
  return (
    <>
      {range(5).map((step) => (
        <g key={step}>
          {box(20, 24 + step * 20, 74, 12, "fl", `step${step}`)}
          {glowRect([step], seconds, 20, 24 + step * 20, 74, 12, "fl lit", 4)}
          <rect className="fl dashbox" x={parts[step][0]} y={parts[step][1]} width={parts[step][2]} height={parts[step][3]} rx={6} />
          <rect className={`fl lit ${at("from", step, seconds).className}`} style={cycle(seconds)} x={parts[step][0]} y={parts[step][1]} width={parts[step][2]} height={parts[step][3]} rx={6} />
        </g>
      ))}
      <rect className={`ln wide ${at("from", 5, seconds).className}`} style={cycle(seconds)} x={126} y={18} width={94} height={96} rx={10} fill="none" />
    </>
  );
};

// ── Idiomatic patterns and optimisations ────────────────────────────────────

export const idiMemoize: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const slot = int(0, 3);
  const cell = (index: number) => 152 + index * 20;
  const target: Point = [cell(slot) + 8, 104];
  return (
    <>
      {box(96, 28, 44, 40, "fl")}
      {glowRect([1], seconds, 96, 28, 44, 40)}
      {range(4).map((i) => box(cell(i), 96, 16, 16, "fl", i))}
      <rect className={`hot ${at("from", 2, seconds).className}`} style={cycle(seconds)} x={cell(slot)} y={96} width={16} height={16} rx={5} />
      {leg(0, [14, 48], [94, 48], seconds, "hot", 3, "call")}
      {leg(1, [142, 58], target, seconds, "fl lit", 3, "store")}
      {leg(3, [14, 62], [target[0] - 8, 96], seconds, "hot", 3, "again")}
      {leg(4, [target[0] - 8, 96], [14, 62], seconds, "fl lit", 4, "answer")}
    </>
  );
};

export const idiLazy: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const cells = 8;
  const width = (200 - 4 * (cells - 1)) / cells;
  const x = (i: number) => 20 + i * (width + 4);
  const demanded = [...new Set(range(3).map(() => int(0, cells - 1)))].sort((a, b) => a - b);
  return (
    <>
      {range(cells).map((i) => (
        <g key={i}>
          {box(x(i), 24, width, 24, "fl")}
          <rect className={`hot ${at("from", 0, seconds).className}`} style={cycle(seconds)} x={x(i)} y={24} width={width} height={24} rx={5} />
          {box(x(i), 86, width, 24, "fl dashbox")}
        </g>
      ))}
      {demanded.map((cell, order) => (
        <g key={cell}>
          {leg(order, [x(cell) + width / 2, 128], [x(cell) + width / 2, 112], seconds, "fl lit", 3, "ask")}
          <rect className={`hot ${at("from", order + 1, seconds).className}`} style={cycle(seconds)} x={x(cell)} y={86} width={width} height={24} rx={5} />
        </g>
      ))}
    </>
  );
};

export const idiBatching: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  return (
    <>
      <line className="ln faint" x1={10} y1={CY} x2={230} y2={CY} />
      {box(94, CY - 24, 60, 48, "fl")}
      {range(5).map((i) => (
        <rect key={i} className={`hot ${at("from", i, seconds).className}`} style={cycle(seconds)} x={99 + i * 10.6} y={CY - 17} width={8} height={34} rx={3} />
      ))}
      {range(5).map((i) => leg(i, [12, CY + (i % 2 ? 6 : -6)], [92, CY], seconds, "hot", 2.5, i))}
      {leg(5, [156, CY], [226, CY], seconds, "fl lit", 8, "flush")}
    </>
  );
};

export const idiDebounce: MotifDraw = ({ float }) => {
  const seconds = float(5, 8);
  const slotWidth = 215 / 6;
  const tickX = (slot: number) => 14 + (slot + 0.5) * slotWidth;
  return (
    <>
      <line className="ln faint" x1={14} y1={46} x2={229} y2={46} />
      <line className="ln faint" x1={14} y1={102} x2={229} y2={102} />
      {range(3).map((slot) => <rect key={slot} className={`hot ${at("from", slot, seconds).className}`} style={cycle(seconds)} x={tickX(slot) - 2} y={30} width={4} height={32} rx={2} />)}
      {glowRect([3, 4], seconds, tickX(3) - slotWidth / 2, 70, slotWidth * 2, 14, "band", 4)}
      <circle className={`hot ${at("from", 5, seconds).className}`} style={cycle(seconds)} cx={tickX(5)} cy={102} r={8} />
      <line className="ln wide a-sweepx" style={cycle(seconds)} x1={14} y1={22} x2={14} y2={126} />
    </>
  );
};

export const idiPool: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const cell = (index: number): Point => [112 + index * 28, CY];
  const borrower = (slot: number): Point => [20, 52 + (slot % 3) * 22];
  const trips: Array<[slot: number, cell: number, back: boolean]> = [[0, 0, false], [1, 1, false], [2, 0, true], [3, 0, false], [4, 1, true], [5, 0, true]];
  return (
    <>
      {box(98, CY - 28, 124, 56, "fl")}
      {range(4).map((i) => box(cell(i)[0] - 12, CY - 18, 24, 36, "fl", i))}
      {glowRect([1, 4], seconds, cell(0)[0] - 12, CY - 18, 24, 36)}
      {glowRect([2, 3], seconds, cell(1)[0] - 12, CY - 18, 24, 36)}
      {trips.map(([slot, index, back]) => {
        const [from, to] = back ? [cell(index), borrower(slot)] : [borrower(slot), cell(index)];
        return leg(slot, from, [to[0] + (back ? 0 : -12), to[1]], seconds, back ? "fl lit" : "hot", 3, slot);
      })}
    </>
  );
};

export const idiZeroCopy: MotifDraw = ({ float }) => {
  const seconds = float(5, 8);
  return (
    <>
      {box(20, 24, 50, 30, "fl lit")}
      {box(170, 24, 50, 30, "fl dashbox")}
      {[0, 1].map((slot) => leg(slot, [72, 34 + slot * 12], [168, 34 + slot * 12], seconds, "hot", 3, slot))}
      <rect className={`fl lit ${at("from", 2, seconds).className}`} style={cycle(seconds)} x={170} y={24} width={50} height={30} rx={8} />
      <line className="ln faint" x1={14} y1={75} x2={226} y2={75} />
      {box(20, 92, 50, 30, "fl lit")}
      {box(170, 92, 50, 30, "fl")}
      <path className={`trace ${at("from", 0, seconds).className}`} style={cycle(seconds)} d="M170 107 L72 107" />
      <circle className="hot" cx={176} cy={107} r={4} />
    </>
  );
};

export const idiCow: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  return (
    <>
      {box(96, 24, 48, 32, "fl lit")}
      {box(14, 18, 40, 20, "fl")}
      {box(14, 90, 40, 20, "fl")}
      <line className="ln" x1={54} y1={28} x2={96} y2={40} />
      <line className={`ln ${at("until", 2, seconds).className}`} style={cycle(seconds)} x1={54} y1={100} x2={96} y2={46} />
      {glowRect([2], seconds, 14, 90, 40, 20, "hot", 6)}
      {leg(3, [120, 58], [120, 90], seconds, "fl lit", 4, "copy")}
      <rect className={`fl lit ${at("from", 4, seconds).className}`} style={cycle(seconds)} x={96} y={92} width={48} height={32} rx={9} />
      <line className={`ln ${at("from", 4, seconds).className}`} style={cycle(seconds)} x1={54} y1={100} x2={96} y2={106} />
    </>
  );
};

export const idiArena: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const sizes = range(6).map(() => int(18, 44));
  const gap = 4;
  const scale = (200 - gap * 5) / sizes.reduce((total, size) => total + size, 0);
  let cursor = 20;
  const cells = sizes.map((size) => {
    const x = cursor;
    cursor += size * scale + gap;
    return { x, width: size * scale };
  });
  return (
    <>
      {cells.map((cell, i) => (
        <g key={i}>
          {box(cell.x, 48, cell.width, 36, "fl dashbox")}
          <rect className={`hot ${at("from", i, seconds).className}`} style={cycle(seconds)} x={cell.x} y={48} width={cell.width} height={36} rx={6} />
        </g>
      ))}
      <path className={`trace ${at("from", 5, seconds).className}`} style={cycle(seconds)} d="M20 102 H220" />
    </>
  );
};

export const idiSimd: MotifDraw = ({ float }) => {
  const seconds = float(5, 8);
  const lane = (y: number) => grid(6, 1, 20, y, 200, 22, () => "fl", undefined, 4);
  const cellWidth = (200 - 5 * 4) / 6;
  const x = (i: number) => 20 + i * (cellWidth + 4);
  return (
    <>
      {lane(28)}
      {lane(86)}
      {range(6).map((i) => <rect key={`s${i}`} className={`hot ${at("on", i, seconds).className}`} style={cycle(seconds)} x={x(i)} y={28} width={cellWidth} height={22} rx={5} />)}
      {range(6).map((i) => <rect key={`v${i}`} className={`hot ${i < 3 ? "a-half-a" : "a-half-b"}`} style={cycle(seconds)} x={x(i)} y={86} width={cellWidth} height={22} rx={5} />)}
    </>
  );
};

// ── Tips and tricks ─────────────────────────────────────────────────────────

export const tipPyramid: MotifDraw = ({ float }) => {
  const tiers = [
    { y: 22, cells: 2, width: 70, pace: 3.6 },
    { y: 58, cells: 4, width: 130, pace: 2 },
    { y: 94, cells: 8, width: 200, pace: 1.1 },
  ];
  return (
    <>
      {tiers.map((tier, t) => {
        const gap = 4;
        const cellWidth = (tier.width - gap * (tier.cells - 1)) / tier.cells;
        const left = CX - tier.width / 2;
        return range(tier.cells).map((i) => (
          <g key={`${t}-${i}`}>
            <rect className="fl" x={left + i * (cellWidth + gap)} y={tier.y} width={cellWidth} height={28} rx={Math.min(5, cellWidth / 3)} />
            <rect className="hot a-blink" style={cycle(tier.pace, float(0, tier.pace))} x={left + i * (cellWidth + gap)} y={tier.y} width={cellWidth} height={28} rx={Math.min(5, cellWidth / 3)} />
          </g>
        ));
      })}
    </>
  );
};

/** Work forks off main onto a branch, grows a few commits, then merges back as a merge commit while main kept moving. */
export const tipGitBranch: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 11));
  const featureCommits = int(2, 3);
  const mainY = 100;
  const featureY = 44;
  const forkX = 70;
  const mergeX = 200;
  const main = [26, forkX, 135, mergeX];
  const feature = range(featureCommits).map((i) => forkX + 34 + (i * (mergeX - forkX - 68)) / Math.max(featureCommits - 1, 1));
  const commit = (x: number, y: number, when: number, key: string, merge = false) => (
    <g key={key}>
      <circle className="fl" cx={x} cy={y} r={6.5} />
      <circle className={merge ? "hot a-s" : "fl lit a-s"} cx={x} cy={y} r={6.5} {...script.play(staysFrom(when))} />
    </g>
  );
  const curve = (d: string, when: number, key: string) => <path key={key} className="ln a-s" d={d} {...script.play(staysFrom(when))} />;
  return (
    <>
      {script.sheet()}
      <line className="ln faint" x1={main[0]} y1={mainY} x2={main[3]} y2={mainY} />
      {commit(main[0], mainY, 0.06, "c0")}
      {commit(main[1], mainY, 0.14, "c1")}
      {curve(`M${forkX} ${mainY - 6} C${forkX + 16} ${mainY - 30} ${feature[0] - 16} ${featureY + 24} ${feature[0]} ${featureY + 6}`, 0.22, "fork")}
      {feature.map((x, i) => <g key={x}>{i > 0 && curve(`M${feature[i - 1] + 6} ${featureY} H${x - 6}`, 0.3 + i * 0.1, `f${i}`)}{commit(x, featureY, 0.28 + i * 0.1, `feature${i}`)}</g>)}
      {commit(main[2], mainY, 0.5, "c2")}
      {curve(`M${feature[feature.length - 1]} ${featureY + 6} C${feature[feature.length - 1] + 20} ${featureY + 30} ${mergeX - 20} ${mainY - 30} ${mergeX - 4} ${mainY - 6}`, 0.66, "merge")}
      {commit(main[3], mainY, 0.7, "merge-commit", true)}
      <circle className="ln a-s" cx={main[3]} cy={mainY} r={9} {...script.play([{ at: 0, o: 0, sx: 1, sy: 1 }, { at: 0.7, o: 0, sx: 1, sy: 1 }, { at: 0.72, o: 0.9, sx: 1, sy: 1 }, { at: 0.8, o: 0, sx: 1.8, sy: 1.8 }])} />
    </>
  );
};

export const tipGitInternals: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const commitBox: Point = [20, 44];
  const treeBox: Point = [92, 44];
  const blobs: Point[] = [[170, 18], [170, 54], [170, 90]];
  const hash = (x: number, y: number) => range(4).map((i) => <rect key={`${x}${y}${i}`} className="ln faint" x={x + 5 + i * 10} y={y + 20} width={7} height={3} />);
  return (
    <>
      <line className="ln faint" x1={commitBox[0] + 48} y1={commitBox[1] + 15} x2={treeBox[0]} y2={treeBox[1] + 15} />
      <path className={`trace ${at("from", 1, seconds).className}`} style={cycle(seconds)} d={`M${commitBox[0] + 48} ${commitBox[1] + 15} H${treeBox[0]}`} />
      {blobs.map((blob, i) => (
        <g key={i}>
          <path className="ln faint" d={`M${treeBox[0] + 48} ${treeBox[1] + 15} L${blob[0]} ${blob[1] + 14}`} />
          <path className={`trace ${at("from", 2 + i, seconds).className}`} style={cycle(seconds)} d={`M${treeBox[0] + 48} ${treeBox[1] + 15} L${blob[0]} ${blob[1] + 14}`} />
          {box(blob[0], blob[1], 48, 28, "fl")}
          {glowRect([2 + i], seconds, blob[0], blob[1], 48, 28)}
          {hash(blob[0], blob[1])}
        </g>
      ))}
      {box(commitBox[0], commitBox[1], 48, 30, "fl")}{glowRect([0], seconds, commitBox[0], commitBox[1], 48, 30)}{hash(commitBox[0], commitBox[1] - 2)}
      {box(treeBox[0], treeBox[1], 48, 30, "fl")}{glowRect([1], seconds, treeBox[0], treeBox[1], 48, 30)}{hash(treeBox[0], treeBox[1] - 2)}
      {box(commitBox[0], 104, 48, 22, "fl dashbox")}
      <line className="ln faint dash" x1={commitBox[0] + 24} y1={104} x2={commitBox[0] + 24} y2={commitBox[1] + 30} />
    </>
  );
};

export const tipRebase: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const mainY = 104;
  const featureY = 44;
  const main = [26, 66, 106, 146, 186];
  const oldFeature = [96, 132];
  const newFeature = [176, 212];
  const dot = (x: number, y: number, look: string, key: string, animation?: SlotAnimation) => (
    <circle key={key} className={`${look} ${animation?.className ?? ""}`} style={animation?.style} cx={x} cy={y} r={7} />
  );
  return (
    <>
      <line className="ln faint" x1={main[0]} y1={mainY} x2={main[4]} y2={mainY} />
      {main.map((x, i) => dot(x, mainY, i === 1 || i === 3 ? "fl lit" : "fl", `m${i}`))}
      <line className={`ln faint ${at("until", 2, seconds).className}`} style={cycle(seconds)} x1={main[1]} y1={mainY} x2={oldFeature[0]} y2={featureY} />
      <line className={`ln faint ${at("until", 3, seconds).className}`} style={cycle(seconds)} x1={oldFeature[0]} y1={featureY} x2={oldFeature[1]} y2={featureY} />
      {dot(oldFeature[0], featureY, "fl lit", "old0", at("until", 2, seconds))}
      {dot(oldFeature[1], featureY, "fl lit", "old1", at("until", 3, seconds))}
      {leg(3, [oldFeature[0], featureY], [newFeature[0], featureY], seconds, "hot", 7, "replay0")}
      {leg(4, [oldFeature[1], featureY], [newFeature[1], featureY], seconds, "hot", 7, "replay1")}
      <line className={`ln faint ${at("from", 4, seconds).className}`} style={cycle(seconds)} x1={main[3]} y1={mainY} x2={newFeature[0]} y2={featureY} />
      <line className={`ln faint ${at("from", 5, seconds).className}`} style={cycle(seconds)} x1={newFeature[0]} y1={featureY} x2={newFeature[1]} y2={featureY} />
      {dot(newFeature[0], featureY, "hot", "new0", at("from", 4, seconds))}
      {dot(newFeature[1], featureY, "hot", "new1", at("from", 5, seconds))}
    </>
  );
};

export const tipTdd: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const cellWidth = 26;
  const lines = range(5).map(() => ({ indent: int(0, 3) * 8, width: int(30, 66) }));
  return (
    <>
      {range(6).map((i) => {
        const x = 18 + (i % 3) * (cellWidth + 6);
        const y = 34 + Math.floor(i / 3) * 40;
        return (
          <g key={i}>
            {box(x, y, cellWidth, 30, "fl dashbox")}
            <rect className={`fl lit ${at("from", i, seconds).className}`} style={cycle(seconds)} x={x} y={y} width={cellWidth} height={30} rx={8} />
          </g>
        );
      })}
      {lines.map((line, i) => (
        <g key={i}>
          <line className="ln wide a-half-a" style={cycle(seconds)} x1={130 + line.indent} y1={30 + i * 18} x2={130 + line.indent + line.width} y2={30 + i * 18} />
          <line className="trace a-half-b" style={cycle(seconds)} x1={130} y1={30 + i * 18} x2={196} y2={30 + i * 18} />
        </g>
      ))}
    </>
  );
};

export const tipBisect: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const commits = 8;
  const culprit = int(1, commits - 1);
  const gap = 4;
  const width = (200 - gap * (commits - 1)) / commits;
  const x = (i: number) => 20 + i * (width + gap);
  let low = 0;
  let high = commits - 1;
  const probes = range(3).map(() => {
    const middle = (low + high) >> 1;
    const step = { low, high, middle };
    if (middle >= culprit) high = middle;
    else low = middle + 1;
    return step;
  });
  return (
    <>
      {range(commits).map((i) => box(x(i), 62, width, 28, i >= culprit ? "fl lit" : "fl", i))}
      {probes.map((step, probe) => {
        const slots = [probe * 2, probe * 2 + 1];
        return (
          <g key={probe}>
            {glowRect(slots, seconds, x(step.low) - 2, 56, x(step.high) - x(step.low) + width + 4, 40, "band", 8)}
            {over("on", slots, seconds, (a, slot) => <path key={slot} className={`hot ${a.className}`} style={a.style} d={`M${x(step.middle) + width / 2} 52 l-6 -10 h12 z`} />)}
          </g>
        );
      })}
      <rect className={`ln wide ${at("from", 5, seconds).className}`} style={cycle(seconds)} x={x(culprit) - 2} y={60} width={width + 4} height={32} rx={8} fill="none" />
    </>
  );
};

export const tipFeatureFlag: MotifDraw = ({ pick, float }) => {
  const seconds = float(4, 7);
  const share = pick([0.25, 0.375, 0.5]);
  const requests = 8;
  const origin: Point = [70, CY];
  const oldTarget: Point = [200, 36];
  const newTarget: Point = [200, 114];
  return (
    <>
      {box(24, CY - 12, 46, 24, "fl")}
      <circle className="hot a-move" style={{ ...cycle(seconds), ...vars({ "--dx": "22px", "--dy": "0px" }) }} cx={36} cy={CY} r={8} />
      <line className="ln faint" x1={origin[0]} y1={CY} x2={oldTarget[0] - 18} y2={oldTarget[1]} />
      <line className="ln faint dash" x1={origin[0]} y1={CY} x2={newTarget[0] - 18} y2={newTarget[1]} />
      {box(oldTarget[0] - 18, oldTarget[1] - 14, 36, 28, "fl")}
      {box(newTarget[0] - 18, newTarget[1] - 14, 36, 28, "fl lit")}
      {range(requests).map((i) => {
        const target = i < requests * share ? newTarget : oldTarget;
        return <circle key={i} className="hot a-hop" style={{ ...cycle(seconds, (i * seconds) / requests), ...vars({ "--dx": `${target[0] - 18 - origin[0]}px`, "--dy": `${target[1] - origin[1]}px` }) }} cx={origin[0]} cy={origin[1]} r={3} />;
      })}
    </>
  );
};

export const tipFocus: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const radius = 36;
  const interruptions = int(4, 7);
  return (
    <>
      <circle className="ln faint" cx={CX} cy={CY} r={radius} />
      <path className="trace a-draw" style={cycle(seconds)} pathLength={1} d={`M${CX} ${CY - radius} A${radius} ${radius} 0 1 1 ${CX} ${CY + radius} A${radius} ${radius} 0 1 1 ${CX} ${CY - radius}`} />
      <circle className="hot a-ping" style={cycle(2)} cx={CX} cy={CY} r={5} />
      {range(interruptions).map((i) => {
        const angle = (i / interruptions) * Math.PI * 2 + float(0, 0.4);
        const start: Point = [CX + Math.cos(angle) * 100, CY + Math.sin(angle) * 62];
        return <circle key={i} className="fl a-hop" style={{ ...cycle(float(2.4, 4.4), -float(0, 4)), ...vars({ "--dx": `${Math.cos(angle) * -48}px`, "--dy": `${Math.sin(angle) * -30}px` }) }} cx={start[0]} cy={start[1]} r={3.5} />;
      })}
    </>
  );
};
