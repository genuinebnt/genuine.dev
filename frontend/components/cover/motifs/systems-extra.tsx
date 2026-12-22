import { CX, CY, cycle, grid, range, staggered, vars, type MotifDraw } from "./draw";
import { Script, during, staysFrom } from "./script";
import { box } from "./systems-kit";

/** A directory entry resolving to an inode whose pointers reach data blocks, one through an indirect block. */
export const sysInode: MotifDraw = ({ int, secs }) => {
  const chosen = int(0, 3);
  const entryY = (i: number) => 22 + i * 28;
  const fieldY = (i: number) => 28 + i * 20;
  const blockY = [24, 52, 80];
  return (
    <>
      {range(4).map((i) => box(18, entryY(i), 44, 16, i === chosen ? "fl lit" : "fl", i))}
      {range(5).map((i) => box(96, fieldY(i), 40, 16, i < 3 ? "fl lit" : i === 3 ? "fl dashbox" : "fl", `f${i}`))}
      <rect className="ln" x={92} y={22} width={48} height={106} rx={8} />
      {blockY.map((y, i) => <path key={i} className="ln faint" d={`M136 ${fieldY(i) + 8} L176 ${y + 10}`} />)}
      {blockY.map((y, i) => box(176, y, 44, 20, "fl", `b${i}`))}
      <path className="ln faint dash" d={`M136 ${fieldY(3) + 8} L156 112`} />
      {range(3).map((i) => box(158 + i * 21, 108, 18, 18, "fl dashbox", `i${i}`))}
      <path className="trace a-draw" pathLength={1} d={`M62 ${entryY(chosen) + 8} L96 ${fieldY(1) + 8} L136 ${fieldY(1) + 8} L176 ${blockY[1] + 10}`} style={secs(3.5, 4.5)} />
    </>
  );
};

/** A texture's chain of half-size levels, the level in use changing as the surface recedes. */
export const sysMipmap: MotifDraw = ({ int }) => {
  const levels = int(4, 5);
  const seconds = levels * 1.1 + 1;
  let x = 28;
  return (
    <>
      {range(levels).map((level) => {
        const size = 76 / 2 ** level;
        const left = x;
        x += size + 10;
        const cells = Math.max(2, 8 / 2 ** level);
        return (
          <g key={level}>
            {box(left, 118 - size, size, size, "fl", "frame")}
            {grid(cells, cells, left, 118 - size, size, size, (r, c) => ((r + c) % 2 === 0 ? "fl lit" : "fl"))}
            <rect className="band a-flag" x={left - 3} y={115 - size} width={size + 6} height={size + 6} rx={5} style={staggered(level, 1.1, seconds)} />
          </g>
        );
      })}
      <path className="ln faint" d="M20 24 L220 24 M20 24 L20 20 M220 24 L220 20" />
      <circle className="hot a-move" cx={20} cy={24} r={4} style={{ ...cycle(seconds, 0), ...vars({ "--dx": "200px" }) }} />
    </>
  );
};

/** Two frame buffers: one shown while the other is drawn, then they trade roles. */
export const sysDoubleBuffer: MotifDraw = ({ int }) => {
  const rows = int(5, 7);
  const seconds = 6;
  const screens = [26, 138];
  return (
    <>
      {screens.map((left, screen) => (
        <g key={screen}>
          {box(left, 30, 76, 76, "fl", "screen")}
          {range(rows).map((row) => (
            <rect key={row} className="hot a-grow" x={left + 6} y={36 + row * (64 / rows)} width={64} height={64 / rows - 3} rx={2} style={{ ...cycle(seconds, screen * (seconds / 2) + row * 0.15), opacity: 0.6 }} />
          ))}
          <circle className="hot a-fadein" cx={left + 38} cy={20} r={4} style={cycle(seconds, screen * (seconds / 2))} />
        </g>
      ))}
      <path className="ln faint" d="M108 56 L134 56 M126 50 L134 56 L126 62 M134 84 L108 84 M116 78 L108 84 L116 90" />
    </>
  );
};

/** Frames in a ring, a hand sweeping and clearing reference bits until it finds a frame to evict. */
export const sysClockReplacement: MotifDraw = ({ int, secs }) => {
  const frames = int(8, 10);
  const referenced = new Set(range(frames).filter(() => int(0, 2) > 0));
  const victim = int(0, frames - 1);
  referenced.delete(victim);
  const timing = secs(frames * 1.1, frames * 1.1);
  const victimAngle = (victim / frames) * Math.PI * 2 - Math.PI / 2;
  return (
    <>
      {range(frames).map((i) => {
        const angle = (i / frames) * Math.PI * 2 - Math.PI / 2;
        const x = CX + Math.cos(angle) * 40;
        const y = CY + Math.sin(angle) * 40;
        return (
          <g key={i}>
            {box(x - 10, y - 8, 20, 16, i === victim ? "fl dashbox" : "fl lit", "frame")}
            {referenced.has(i) && <circle className="hot a-blink" cx={x} cy={y} r={3} style={cycle(frames * 1.1, (i / frames) * frames * 1.1 + 0.4)} />}
          </g>
        );
      })}
      <rect className="band a-flag" x={CX + Math.cos(victimAngle) * 38 - 14} y={CY + Math.sin(victimAngle) * 38 - 12} width={28} height={24} rx={7} style={timing} />
      <g className="a-spin" style={{ ...timing, animationTimingFunction: `steps(${frames}, jump-none)` }}>
        <line className="trace" x1={CX} y1={CY} x2={CX} y2={CY - 30} />
      </g>
      <circle className="hot" cx={CX} cy={CY} r={3} />
    </>
  );
};

/** Object files whose unresolved symbols are filled in as they merge into one executable. */
export const sysLinker: MotifDraw = ({ int, secs }) => {
  const objects = int(2, 3);
  const rowHeight = 110 / objects;
  return (
    <>
      {range(objects).map((i) => {
        const y = 20 + i * rowHeight;
        return (
          <g key={i}>
            {box(18, y, 62, rowHeight - 10, "fl", "object")}
            {box(24, y + 6, 22, rowHeight - 22, "fl lit", "defined")}
            {box(52, y + 6, 22, rowHeight - 22, "fl dashbox", "unresolved")}
            <path className="trace a-draw" pathLength={1} d={`M80 ${y + (rowHeight - 10) / 2} L150 ${CY}`} style={{ ...secs(4, 4), animationDelay: `${i * 0.5}s` }} />
          </g>
        );
      })}
      {box(150, 20, 70, 110, "fl", "executable")}
      {range(objects + 2).map((i) => <rect key={i} className="hot a-infect" x={156} y={26 + i * (98 / (objects + 2))} width={58} height={98 / (objects + 2) - 6} rx={4} style={staggered(i, 0.5, 5)} />)}
    </>
  );
};

/** Packets crossing a link; one vanishes mid-way and is sent again, leaving a gap the receiver sees. */
export const sysPacketLoss: MotifDraw = ({ int, float }) => {
  const script = new Script(float(8, 10));
  const packets = int(4, 5);
  const lost = int(1, packets - 2);
  const [from, reach] = [52, 122];
  const flight = 0.24;
  const y = CY - 10;
  const leaves = (i: number) => 0.05 + i * 0.1;
  const resend = leaves(packets) + 0.08;
  /** A packet on the line from `at`; every one moves at the same speed, so the gaps between them stay. */
  const packet = (at: number, key: string, share = 1) => (
    <rect key={key} className="hot a-s" x={from} y={y} width={12} height={12} rx={3} {...script.play([{ at, o: 0 }, { at: at + 0.012, o: 1, x: reach * 0.05 }, { at: at + flight * share, o: 1, x: reach * share }, { at: at + flight * share + 0.012, o: 0, x: reach * share }], { ease: "linear", rest: 0 })} />
  );
  return (
    <>
      {script.sheet()}
      {box(14, 52, 34, 40, "fl lit", "sender")}
      {box(192, 52, 34, 40, "fl lit", "receiver")}
      <line className="ln faint" x1={50} y1={CY - 4} x2={190} y2={CY - 4} />
      {range(packets).map((i) => packet(leaves(i), `p${i}`, i === lost ? 0.5 : 1))}
      {packet(resend, "again")}
      <path className="trace a-s" d={`M${from + reach / 2 + 1} ${y - 18} l10 12 m0 -12 l-10 12`} {...script.play(during(leaves(lost) + flight / 2, resend), { rest: 0 })} />
      {range(packets).map((i) => <rect key={`slot${i}`} className="fl" x={50 + i * 28} y={112} width={22} height={10} rx={3} />)}
      {range(packets).map((i) => <rect key={`got${i}`} className="hot a-s" x={50 + i * 28} y={112} width={22} height={10} rx={3} {...script.play(staysFrom((i === lost ? resend : leaves(i)) + flight), { rest: 0.92 })} />)}
    </>
  );
};
