import { CX, CY, grid, range, row, type MotifDraw } from "./draw";
import { Hop, Link, peak, phase, spread, type Point } from "./flow";

const around = (index: number, count: number, rx: number, ry: number): Point => {
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  return [CX + Math.cos(angle) * rx, CY + Math.sin(angle) * ry];
};

export const microMesh: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.6);
  const services = int(4, 6);
  const sidecars = range(services).map((i) => around(i, services, 56, 40));
  return (
    <>
      <circle className="ln a-ripple" cx={CX} cy={CY} r={10} style={phase(seconds, 0)} />
      <circle className="hot" cx={CX} cy={CY} r={6} />
      {range(services).map((i) => {
        const [x, y] = around(i, services, 84, 54);
        const next = sidecars[(i + 1) % services];
        return (
          <g key={i}>
            <Link from={sidecars[i]} to={next} look="ln faint" />
            <rect className="fl" x={x - 11} y={y - 9} width={22} height={18} rx={4} />
            <circle className="fl lit" cx={sidecars[i][0]} cy={sidecars[i][1]} r={4.5} />
            <Hop from={sidecars[i]} to={next} seconds={seconds} at={i / services} size={2.5} />
          </g>
        );
      })}
    </>
  );
};

export const microCircuitBreaker: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const packet = seconds / 5;
  const state = (offset: number) => phase(seconds, offset);
  return (
    <>
      <circle className="fl" cx={28} cy={76} r={10} />
      <rect className="fl lit" x={202} y={62} width={24} height={28} rx={5} />
      <Link from={[40, 76]} to={[200, 76]} />
      <rect className="fl" x={104} y={56} width={32} height={40} rx={6} />
      <g className="a-third" style={state(0)}>
        <rect className="fl lit" x={104} y={56} width={32} height={40} rx={6} />
        {range(3).map((i) => <Hop key={i} from={[42, 76]} to={[198, 76]} seconds={packet} at={i / 3} />)}
      </g>
      <g className="a-third" style={state(2 / 3)}>
        <rect className="hot" x={104} y={56} width={32} height={40} rx={6} />
        {range(2).map((i) => <Hop key={i} from={[42, 76]} to={[98, 76]} seconds={packet} at={i / 2} />)}
      </g>
      <g className="a-third" style={state(1 / 3)}>
        <rect className="fl lit a-blink" x={104} y={56} width={32} height={40} rx={6} style={phase(packet * 2, 0)} />
        <Hop from={[42, 76]} to={[198, 76]} seconds={packet * 2} at={0} size={3.5} />
      </g>
    </>
  );
};

export const microSaga: MotifDraw = ({ int, float }) => {
  const seconds = float(4.5, 6.5);
  const steps = int(4, 5);
  const failedAt = int(2, steps - 1);
  const xs = spread(steps, 30, 210);
  return (
    <>
      {xs.map((x, i) => {
        const forwardAt = 0.05 + (i / steps) * 0.4;
        const compensateAt = 0.55 + ((failedAt - 1 - i) / failedAt) * 0.35;
        return (
          <g key={i}>
            {i < steps - 1 && <Link from={[x + 14, 52]} to={[xs[i + 1] - 14, 52]} look={i < failedAt ? "ln" : "ln dash faint"} />}
            <rect className={i < failedAt ? "fl lit a-blink" : "fl"} x={x - 14} y={38} width={28} height={28} rx={6} style={i < failedAt ? peak(seconds, 0.5, forwardAt + 0.08) : undefined} />
            {i === failedAt && <path className="ln wide a-blink" d={`M ${x - 6} 46 L ${x + 6} 58 M ${x + 6} 46 L ${x - 6} 58`} style={peak(seconds, 0.5, 0.5)} />}
            {i < failedAt && (
              <>
                <Link from={[x, 70]} to={[x, 94]} look="ln faint dash" />
                <circle className="fl lit a-pulse" cx={x} cy={104} r={8} style={peak(seconds, 0.4, compensateAt)} />
              </>
            )}
          </g>
        );
      })}
    </>
  );
};

export const microEventSourcing: MotifDraw = ({ int, float }) => {
  const seconds = float(4, 6);
  const events = int(7, 10);
  return (
    <>
      {row(events, 14, 34, 212, 26, () => "fl lit a-appear", (i) => phase(seconds, 0.1 - (i / events) * 0.2), 3)}
      {row(events, 14, 34, 212, 26, () => "ln faint")}
      <rect className="band a-sweepx" x={12} y={28} width={5} height={38} rx={2} style={phase(seconds, 0)} />
      {[84, 108].map((y, i) => (
        <g key={y}>
          <rect className="ln" x={14} y={y} width={212} height={10} rx={5} />
          <rect className="band a-wrap" x={14} y={y} width={float(110, 212)} height={10} rx={5} style={phase(seconds, 0 - i * 0.02)} />
        </g>
      ))}
    </>
  );
};

export const microApiGateway: MotifDraw = ({ int, float }) => {
  const seconds = float(2.2, 3.4);
  const services = int(3, 5);
  const serviceYs = spread(services, 30, 122);
  return (
    <>
      <rect className="band" x={100} y={22} width={34} height={108} rx={6} />
      {grid(1, 4, 106, 30, 22, 92, () => "fl a-blink", (_, c) => phase(seconds, c * 0.25))}
      {[40, 76, 112].map((y, i) => (
        <g key={y}>
          <circle className="fl" cx={22} cy={y} r={7} />
          <Hop from={[32, y]} to={[96, y]} seconds={seconds} at={i / 3} />
        </g>
      ))}
      {serviceYs.map((y, i) => (
        <g key={i}>
          <Link from={[136, 76]} to={[196, y]} />
          <rect className="fl lit" x={198} y={y - 8} width={24} height={16} rx={4} />
          <Hop from={[138, 76]} to={[194, y]} seconds={seconds} at={i / services + 0.15} />
        </g>
      ))}
    </>
  );
};

export const microBackpressure: MotifDraw = ({ int, float }) => {
  const seconds = float(2, 3);
  const fast = int(4, 6);
  return (
    <>
      <rect className="fl lit" x={14} y={64} width={26} height={24} rx={5} />
      <circle className="fl" cx={214} cy={76} r={10} />
      <rect className="ln" x={74} y={60} width={92} height={32} rx={6} />
      {row(8, 78, 64, 84, 24, () => "fl lit a-infect", (i) => phase(seconds * 3, -i * 0.08))}
      {range(fast).map((i) => <Hop key={i} from={[44, 76]} to={[72, 76]} seconds={seconds} at={i / fast} size={2.5} />)}
      {range(2).map((i) => <Hop key={`out${i}`} from={[170, 76]} to={[202, 76]} seconds={seconds * 2} at={i / 2} size={2.5} />)}
      <Link from={[214, 40]} to={[26, 40]} look="ln dash" />
      {range(2).map((i) => <Hop key={`demand${i}`} from={[212, 40]} to={[28, 40]} seconds={seconds * 2.5} at={i / 2} look="hot" />)}
    </>
  );
};

export const microServiceDiscovery: MotifDraw = ({ int, float }) => {
  const seconds = float(4, 6);
  const instances = int(3, 4);
  const xs = spread(instances, 80, 210);
  return (
    <>
      <circle className="ln a-ripple" cx={CX} cy={36} r={12} style={phase(seconds, 0.3)} />
      <rect className="fl lit" x={CX - 24} y={24} width={48} height={24} rx={5} />
      <circle className="hot" cx={20} cy={96} r={7} />
      {xs.map((x, i) => (
        <g key={i}>
          <rect className="fl" x={x - 12} y={104} width={24} height={20} rx={4} />
          <Hop from={[x, 100]} to={[CX + (x - CX) / 4, 52]} seconds={seconds} at={i / instances} size={2.5} />
        </g>
      ))}
      <Hop from={[26, 92]} to={[CX - 28, 46]} seconds={seconds} at={0.6} />
      <Hop from={[CX - 26, 50]} to={[28, 90]} seconds={seconds} at={0.78} look="hot" size={2.5} />
      <Hop from={[28, 98]} to={[xs[0] - 14, 110]} seconds={seconds} at={0.9} />
    </>
  );
};

export const microBulkhead: MotifDraw = ({ int, float }) => {
  const seconds = float(2.2, 3.4);
  const failing = int(0, 3);
  return (
    <>
      <rect className="band" x={14} y={18} width={212} height={8} rx={4} />
      {range(4).map((i) => {
        const x = 14 + i * 54;
        return (
          <g key={i}>
            <rect className="ln wide" x={x} y={34} width={46} height={92} rx={6} />
            {grid(2, 3, x + 5, 40, 36, 80, () => (i === failing ? "fl lit a-blink" : "fl lit"), () => (i === failing ? phase(seconds / 2, i * 0.1) : undefined))}
            <Hop from={[x + 23, 28]} to={[x + 23, i === failing ? 40 : 70]} seconds={seconds} at={i / 4} />
          </g>
        );
      })}
    </>
  );
};

export const microRetryBackoff: MotifDraw = ({ int, float }) => {
  const seconds = float(4.5, 6.5);
  const attempts = int(4, 5);
  const unit = 190 / (2 ** (attempts - 1) - 1);
  const jitter = range(attempts).map((i) => (i === 0 ? 0 : float(-3, 3)));
  return (
    <>
      <line className="ln" x1={20} y1={96} x2={226} y2={96} />
      <rect className="band a-sweepx" x={19} y={44} width={3} height={52} rx={1.5} style={phase(seconds, 0)} />
      {range(attempts).map((i) => {
        const x = 20 + (2 ** i - 1) * unit + jitter[i];
        const succeeded = i === attempts - 1;
        const arrival = (x - 20) / 215;
        return (
          <g key={i}>
            <line className="ln faint" x1={x} y1={96} x2={x} y2={58} />
            <circle className={succeeded ? "hot a-pulse" : "fl lit a-pulse"} cx={x} cy={52} r={7} style={peak(seconds, 0.4, arrival)} />
            {!succeeded && <path className="ln" d={`M ${x - 3} 49 L ${x + 3} 55 M ${x + 3} 49 L ${x - 3} 55`} />}
          </g>
        );
      })}
    </>
  );
};

export const microCqrs: MotifDraw = ({ float }) => {
  const seconds = float(2.6, 3.8);
  return (
    <>
      <rect className="fl" x={14} y={30} width={44} height={24} rx={5} />
      <rect className="fl lit" x={92} y={30} width={44} height={24} rx={5} />
      <rect className="fl lit" x={92} y={98} width={44} height={24} rx={5} />
      <rect className="fl" x={180} y={98} width={44} height={24} rx={5} />
      <Link from={[58, 42]} to={[92, 42]} />
      <Link from={[114, 54]} to={[114, 98]} look="ln dash" />
      <Link from={[180, 110]} to={[136, 110]} />
      <Hop from={[60, 42]} to={[90, 42]} seconds={seconds} at={0} />
      <Hop from={[114, 56]} to={[114, 96]} seconds={seconds} at={0.35} look="hot" />
      <Hop from={[178, 110]} to={[138, 110]} seconds={seconds} at={0.7} />
      <circle className="ln a-ripple" cx={114} cy={110} r={10} style={peak(seconds, 0, 0.4)} />
    </>
  );
};

export const microTokenBucket: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.6);
  const requests = int(4, 6);
  const dropped = new Set(range(requests).filter(() => float(0, 1) < 0.4));
  return (
    <>
      <rect className="ln wide" x={96} y={44} width={48} height={70} rx={8} />
      {grid(2, 4, 102, 50, 36, 58, () => "fl lit a-infect", (r, c) => phase(seconds * 3, (r * 2 + c) * 0.11))}
      {range(2).map((i) => <Hop key={`refill${i}`} from={[120, 16]} to={[120, 44]} seconds={seconds * 1.5} at={i / 2} size={2.5} />)}
      <circle className="fl" cx={20} cy={78} r={7} />
      {range(requests).map((i) => <Hop key={i} from={[30, 78]} to={dropped.has(i) ? [90, 78] : [222, 78]} seconds={seconds} at={i / requests} look={dropped.has(i) ? "fl lit" : "hot"} />)}
    </>
  );
};

export const microStrangler: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const modules = int(4, 6);
  const cells = Math.ceil(modules / 2);
  return (
    <>
      <rect className="ln dash" x={68} y={26} width={64} height={100} rx={6} />
      {grid(2, cells, 74, 32, 52, 88, () => "fl lit a-fadeout", (r, c) => phase(seconds, -(r * 2 + c) / modules))}
      <circle className="hot" cx={28} cy={76} r={9} />
      {range(modules).map((i) => {
        const y = 30 + (i * 92) / modules;
        return (
          <g key={i}>
            <rect className="fl lit a-fadein" x={176} y={y} width={44} height={(92 / modules) - 6} rx={4} style={phase(seconds, -i / modules)} />
            <Hop from={[40, 76]} to={[172, y + 10]} seconds={seconds / 2} at={i / modules} size={2.5} />
          </g>
        );
      })}
      <Hop from={[40, 76]} to={[64, 76]} seconds={seconds / 3} at={0} />
    </>
  );
};
