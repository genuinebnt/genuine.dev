import { grid, range, row, type MotifDraw } from "./draw";
import { Hop, Link, peak, phase, spread } from "./flow";
import { Script, during, type Point } from "./script";


export const devopsPipeline: MotifDraw = ({ int, float }) => {
  const stages = int(4, 5);
  const seconds = float(3.6, 5.2);
  const ys = 74;
  return (
    <>
      <Link from={[14, ys]} to={[226, ys]} />
      {row(stages, 14, 56, 212, 36, () => "fl a-blink", (i) => peak(seconds, 0.5, 0.1 + (i + 0.5) / (stages + 0.4) * 0.8), 14)}
      <Hop from={[14, ys]} to={[226, ys]} seconds={seconds} at={0.1} size={4} />
      {range(3).map((i) => <rect key={i} className="fl lit a-appear" x={168 + i * 18} y={104} width={12} height={12} rx={3} style={phase(seconds, 0.5 - i * 0.08)} />)}
    </>
  );
};

export const devopsContainer: MotifDraw = ({ int, float }) => {
  const containers = int(2, 4);
  const seconds = float(2.6, 4);
  const width = (192 - (containers - 1) * 8) / containers;
  return (
    <>
      <rect className="fl" x={24} y={112} width={192} height={18} rx={4} />
      <rect className="fl lit" x={24} y={96} width={192} height={12} rx={4} />
      {range(containers).map((c) => {
        const x = 24 + c * (width + 8);
        return (
          <g key={c}>
            {range(3).map((layer) => <rect key={layer} className={layer === 2 ? "fl lit a-blink" : "fl"} x={x} y={84 - layer * 14} width={width} height={11} rx={3} style={layer === 2 ? phase(seconds, c / containers) : undefined} />)}
            <rect className="hot" x={x + width / 2 - 3} y={34} width={6} height={6} rx={2} />
          </g>
        );
      })}
    </>
  );
};

export const devopsScheduler: MotifDraw = ({ int, float }) => {
  const seconds = float(3.2, 4.8);
  const pods = int(4, 7);
  const nodeX = [68, 124, 180];
  const cellWidth = (42 - 3) / 2;
  const cellHeight = (92 - 6) / 3;
  return (
    <>
      <circle className="fl a-blink" cx={22} cy={76} r={9} style={phase(seconds, 0)} />
      {nodeX.map((x) => (
        <g key={x}>
          <rect className="ln faint" x={x} y={24} width={50} height={104} rx={6} />
          {grid(2, 3, x + 4, 30, 42, 92, () => "ln faint")}
        </g>
      ))}
      {range(pods).map((i) => {
        const x = nodeX[int(0, 2)] + 4 + int(0, 1) * (cellWidth + 3);
        const y = 30 + int(0, 2) * (cellHeight + 3);
        const at = i / pods;
        return (
          <g key={i}>
            <Hop from={[28, 76]} to={[x + cellWidth / 2, y + cellHeight / 2]} seconds={seconds} at={at} />
            <rect className="fl lit a-appear" x={x} y={y} width={cellWidth} height={cellHeight} rx={4} style={phase(seconds, at - 0.6)} />
          </g>
        );
      })}
    </>
  );
};

export const devopsBlueGreen: MotifDraw = ({ float }) => {
  const seconds = float(5, 7);
  const swap = phase(seconds, 0);
  const environments = [{ y: 24, group: "a-fadeout" }, { y: 84, group: "a-fadein" }];
  return (
    <>
      <circle className="hot" cx={30} cy={76} r={9} />
      {environments.map(({ y, group }) => (
        <g key={y}>
          <rect className="fl" x={110} y={y} width={112} height={44} rx={6} />
          <g className={group} style={swap}>
            <rect className="fl lit" x={110} y={y} width={112} height={44} rx={6} />
            {range(3).map((i) => <Hop key={i} from={[42, 76]} to={[108, y + 22]} seconds={seconds / 3} at={i / 3} />)}
          </g>
          {grid(4, 1, 118, y + 10, 96, 24, () => "ln faint")}
        </g>
      ))}
    </>
  );
};

export const devopsCanary: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.6);
  const stableDots = int(6, 9);
  return (
    <>
      <circle className="hot" cx={26} cy={70} r={9} />
      {grid(3, 2, 150, 24, 72, 60, () => "fl lit")}
      <rect className="fl lit a-pulse" x={170} y={98} width={32} height={22} rx={5} style={phase(seconds, 0)} />
      {range(stableDots).map((i) => <Hop key={i} from={[38, 70]} to={[148, 38 + (i % 2) * 32]} seconds={seconds} at={i / stableDots} />)}
      <Hop from={[36, 74]} to={[166, 108]} seconds={seconds} at={0.2} size={3.5} look="hot" />
      <rect className="ln" x={14} y={126} width={212} height={6} rx={3} />
      <rect className="band a-grow" x={14} y={126} width={212} height={6} rx={3} style={phase(seconds * 4, 0)} />
    </>
  );
};

export const devopsObservability: MotifDraw = ({ int, float }) => {
  const seconds = float(3, 4.6);
  const rows = int(4, 6);
  const wave = `M 18 ${100 - float(10, 30)} ` + range(6).map((i) => `L ${18 + (i + 1) * 9} ${100 - float(10, 60)}`).join(" ");
  return (
    <>
      {[12, 88, 164].map((x) => <rect key={x} className="fl" x={x} y={28} width={64} height={100} rx={6} />)}
      <path className="trace a-draw" pathLength={1} d={wave} style={phase(seconds, 0)} />
      {range(rows).map((i) => <rect key={`l${i}`} className="ln a-grow" x={96} y={40 + i * 14} width={float(26, 48)} height={4} rx={2} style={phase(seconds, -i * 0.12)} />)}
      {range(rows).map((i) => {
        const offset = i * (36 / rows);
        return <rect key={`t${i}`} className="fl lit a-grow" x={172 + offset} y={40 + i * 14} width={float(12, 28)} height={6} rx={2} style={phase(seconds, -i * 0.1)} />;
      })}
    </>
  );
};

export const devopsIac: MotifDraw = ({ int, float }) => {
  const seconds = float(3.6, 5.2);
  const lines = int(4, 6);
  return (
    <>
      <rect className="fl" x={14} y={28} width={68} height={96} rx={6} />
      {range(lines).map((i) => <rect key={i} className="ln wide a-grow" x={22 + (i % 2) * 6} y={38 + i * 14} width={float(24, 46)} height={3} rx={2} style={phase(seconds, -i * 0.1)} />)}
      <Link from={[88, 76]} to={[146, 76]} look="ln dash" />
      <Hop from={[88, 76]} to={[146, 76]} seconds={seconds / 2} at={0} />
      {grid(3, 3, 154, 32, 72, 88, () => "ln faint")}
      {grid(3, 3, 154, 32, 72, 88, () => "fl lit a-appear", (r, c) => phase(seconds, 0.3 - (r * 3 + c) * 0.07))}
    </>
  );
};

/** Someone changes the cluster by hand; the operator notices the drift from what git says and applies git's version back. */
export const devopsGitOps: MotifDraw = ({ int, float }) => {
  const script = new Script(float(9, 12));
  const drifted = int(0, 8);
  const columns = 3;
  const cell = { x: 172 + (drifted % columns) * 20, y: 40 + Math.floor(drifted / columns) * 24 };
  const watcher: Point = { x: 118, y: 76 };
  const target: Point = { x: cell.x + 8, y: cell.y + 9 };
  const repo: Point = { x: 58, y: 76 };
  const flight = (from: Point, to: Point, start: number, length: number) => script.play([{ at: 0, o: 0 }, { at: start, x: 0, y: 0, o: 0 }, { at: start + 0.015, x: 0, y: 0, o: 1 }, { at: start + length, x: to.x - from.x, y: to.y - from.y, o: 1 }, { at: start + length + 0.015, x: to.x - from.x, y: to.y - from.y, o: 0 }], { rest: 0 });
  return (
    <>
      {script.sheet()}
      <rect className="fl" x={14} y={36} width={44} height={80} rx={7} />
      {range(3).map((i) => <circle key={i} className="fl lit" cx={36} cy={52 + i * 18} r={4.5} />)}
      <circle className="hot a-s" cx={36} cy={52} r={4.5} {...script.play(during(0.04, 0.9, 0.03))} />
      <line className="ln faint dash" x1={repo.x} y1={repo.y} x2={170} y2={repo.y} />
      <circle className="fl" cx={watcher.x} cy={watcher.y} r={11} />
      <circle className="ln a-s" cx={watcher.x} cy={watcher.y} r={11} {...script.play([{ at: 0, o: 0 }, { at: 0.34, o: 0, sx: 1, sy: 1 }, { at: 0.4, o: 0.9, sx: 1, sy: 1 }, { at: 0.5, o: 0, sx: 2.2, sy: 2.2 }])} />
      <circle className="hot" cx={watcher.x} cy={watcher.y} r={3} />
      {grid(columns, 3, 172, 40, 60, 72, () => "fl lit")}
      <rect className="hot a-s" x={cell.x} y={cell.y} width={16} height={18} rx={4} {...script.play([{ at: 0, o: 0.55 }, { at: 0.18, o: 0.55 }, { at: 0.24, o: 0 }, { at: 0.64, o: 0 }, { at: 0.7, o: 0.55 }, { at: 0.92, o: 0.55 }, { at: 0.97, o: 0 }])} />
      <rect className="fl dashbox a-s" x={cell.x} y={cell.y} width={16} height={18} rx={4} {...script.play(during(0.24, 0.66, 0.02))} />
      <circle className="hot a-s" cx={repo.x} cy={repo.y} r={3} {...flight(repo, watcher, 0.1, 0.1)} />
      <circle className="hot a-s" cx={watcher.x} cy={watcher.y} r={3} {...flight(watcher, target, 0.52, 0.12)} />
    </>
  );
};

export const devopsRolling: MotifDraw = ({ int, float }) => {
  const seconds = float(4, 6);
  const pods = int(5, 8);
  return (
    <>
      <rect className="band" x={14} y={26} width={212} height={8} rx={4} />
      {row(pods, 14, 54, 212, 44, () => "fl")}
      {row(pods, 14, 54, 212, 44, () => "fl lit a-fadein", (i) => phase(seconds, -i / pods))}
      {range(pods).map((i) => <Hop key={i} from={[14 + (212 / pods) * (i + 0.5), 36]} to={[14 + (212 / pods) * (i + 0.5), 52]} seconds={seconds / 2} at={i / pods} size={2.5} />)}
    </>
  );
};

export const devopsChaos: MotifDraw = ({ int, float }) => {
  const seconds = float(2.6, 4);
  const columns = 6;
  const killed = new Set(range(3).map(() => int(0, columns * 3 - 1)));
  const cellWidth = (212 - 3 * (columns - 1)) / columns;
  const cellHeight = (96 - 6) / 3;
  return (
    <>
      {grid(columns, 3, 14, 30, 212, 96, (r, c) => (killed.has(r * columns + c) ? "fl lit a-blink" : "fl lit"), (r, c) => phase(seconds * 2, (r * columns + c) * 0.13))}
      {[...killed].map((index, n) => {
        const x = 14 + (index % columns) * (cellWidth + 3) + cellWidth / 2;
        const y = 30 + Math.floor(index / columns) * (cellHeight + 3) + cellHeight / 2;
        return <circle key={index} className="ln a-ripple" cx={x} cy={y} r={7} style={phase(seconds * 2, n * 0.2)} />;
      })}
    </>
  );
};
