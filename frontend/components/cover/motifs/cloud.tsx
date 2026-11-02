import { grid, range, row, type MotifDraw } from "./draw";
import { Hop, Link, peak, phase, spread } from "./flow";

export const cloudVpc: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.8);
  const privateRows = int(2, 4);
  return (
    <>
      <rect className="ln dash" x={44} y={20} width={188} height={112} rx={10} />
      <rect className="fl" x={54} y={32} width={72} height={88} rx={6} />
      <rect className="fl" x={150} y={32} width={72} height={88} rx={6} />
      {grid(2, 2, 62, 42, 56, 68, () => "fl lit")}
      {grid(2, privateRows, 158, 42, 56, 68, () => "fl")}
      <rect className="hot" x={14} y={66} width={14} height={20} rx={3} />
      <Link from={[28, 76]} to={[60, 76]} />
      {range(3).map((i) => <Hop key={`in${i}`} from={[30, 76]} to={[90, 76]} seconds={seconds} at={i / 3} />)}
      {range(2).map((i) => <Hop key={`out${i}`} from={[100, 76]} to={[186, 76]} seconds={seconds} at={i / 2 + 0.15} />)}
    </>
  );
};

export const cloudIam: MotifDraw = ({ int, float }) => {
  const seconds = float(2.2, 3.4);
  const denied = int(0, 2);
  const ys = [38, 76, 114];
  return (
    <>
      <rect className="band" x={112} y={22} width={14} height={108} rx={4} />
      {ys.map((y, i) => (
        <g key={i}>
          <circle className="fl" cx={24} cy={y} r={7} />
          <rect className="fl lit" x={204} y={y - 8} width={16} height={16} rx={4} />
          <Link from={[32, y]} to={[202, y]} />
          {i === denied ? (
            <>
              <Hop from={[34, y]} to={[106, y]} seconds={seconds} at={i / 3} />
              <circle className="ln a-ripple" cx={119} cy={y} r={5} style={phase(seconds, i / 3 - 0.8)} />
            </>
          ) : (
            <Hop from={[34, y]} to={[200, y]} seconds={seconds} at={i / 3} />
          )}
        </g>
      ))}
    </>
  );
};

export const cloudQueue: MotifDraw = ({ int, float }) => {
  const seconds = float(2.6, 4);
  const consumers = int(1, 3);
  return (
    <>
      <rect className="ln" x={68} y={58} width={104} height={36} rx={6} />
      {row(8, 74, 64, 92, 24, () => "fl a-infect", (i) => phase(seconds * 2, -i * 0.07))}
      {range(int(2, 3)).map((i) => <Hop key={`p${i}`} from={[18, 76]} to={[64, 76]} seconds={seconds} at={i / 3} />)}
      {range(consumers).map((i) => <Hop key={`c${i}`} from={[176, 76]} to={[222, 52 + i * (48 / Math.max(consumers - 1, 1))]} seconds={seconds * 1.6} at={i / consumers} />)}
    </>
  );
};

export const cloudServerless: MotifDraw = ({ int, float }) => {
  const slots = int(4, 7);
  const gap = 196 / slots;
  return (
    <>
      <rect className="band" x={14} y={18} width={212} height={8} rx={4} />
      {range(slots).map((i) => {
        const seconds = float(2.8, 4.4);
        const at = float(0, 1);
        const x = 22 + gap * (i + 0.5);
        return (
          <g key={i}>
            <rect className="ln dash" x={x - gap / 2 + 3} y={92} width={gap - 6} height={30} rx={5} />
            <rect className="fl lit a-appear" x={x - gap / 2 + 3} y={92} width={gap - 6} height={30} rx={5} style={phase(seconds, at - 0.6)} />
            <Hop from={[x, 28]} to={[x, 88]} seconds={seconds} at={at} />
          </g>
        );
      })}
    </>
  );
};

export const cloudObjectStore: MotifDraw = ({ int, float }) => {
  const columns = int(4, 6);
  const seconds = float(2.4, 3.6);
  return (
    <>
      <rect className="fl" x={92} y={30} width={134} height={92} rx={8} />
      <line className="ln faint" x1={92} y1={44} x2={226} y2={44} />
      {grid(columns, 3, 100, 52, 118, 62, () => "fl lit a-infect", (r, c) => phase(float(3, 6), (r * columns + c) / (columns * 3)))}
      {[56, 76, 96].map((y, i) => <rect key={i} className="fl" x={16} y={y} width={22 + i * 8} height={8} rx={3} />)}
      {range(3).map((i) => <Hop key={i} from={[48, 76]} to={[96, 62 + i * 14]} seconds={seconds} at={i / 3} />)}
    </>
  );
};

export const cloudLoadBalancer: MotifDraw = ({ int, float }) => {
  const seconds = float(2.2, 3.4);
  const backends = int(3, 5);
  const down = int(0, 1) === 1 ? int(0, backends - 1) : -1;
  const ys = spread(backends, 30, 122);
  return (
    <>
      {range(3).map((i) => <Hop key={`c${i}`} from={[14, 40 + i * 36]} to={[62, 76]} seconds={seconds} at={i / 3} />)}
      <circle className="hot" cx={76} cy={76} r={10} />
      {ys.map((y, i) => (
        <g key={i}>
          <Link from={[86, 76]} to={[190, y]} look={i === down ? "ln dash faint" : "ln faint"} />
          <rect className={i === down ? "ln dash" : "fl lit a-blink"} x={190} y={y - 8} width={28} height={16} rx={4} style={peak(seconds, 0.5, (i + 0.9) / backends)} />
          {i !== down && <Hop from={[88, 76]} to={[186, y]} seconds={seconds} at={i / backends} />}
        </g>
      ))}
    </>
  );
};

export const cloudAutoscale: MotifDraw = ({ int, float }) => {
  const seconds = float(3.2, 5);
  const instances = int(6, 9);
  return (
    <>
      <line className="ln dash" x1={14} y1={40} x2={226} y2={40} />
      {row(11, 14, 24, 212, 40, () => "fl lit a-bar", (i) => phase(seconds, i * 0.06))}
      {row(instances, 14, 84, 212, 30, (i) => (i === 0 ? "fl lit" : "fl lit a-flip"), (i) => phase(seconds, -i * 0.5 / instances))}
    </>
  );
};

export const cloudCdn: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.6);
  const edges = int(3, 5);
  const xs = spread(edges, 32, 208);
  return (
    <>
      <circle className="ln a-ripple" cx={120} cy={32} r={12} style={phase(seconds, 0)} />
      <rect className="hot" x={110} y={22} width={20} height={20} rx={5} />
      {xs.map((x, i) => (
        <g key={i}>
          <Link from={[120, 42]} to={[x, 76]} look="ln dash faint" />
          <rect className="fl lit a-ping" x={x - 10} y={76} width={20} height={14} rx={4} style={phase(seconds, i / edges)} />
          <Hop from={[x, 126]} to={[x, 96]} seconds={seconds} at={i / edges} />
          <Hop from={[x + 8, 126]} to={[x + 8, 96]} seconds={seconds} at={i / edges + 0.4} />
        </g>
      ))}
      <Hop from={[120, 44]} to={[xs[0], 72]} seconds={seconds * 2.2} at={0.3} size={2.5} />
    </>
  );
};

export const cloudRegions: MotifDraw = ({ int, float }) => {
  const seconds = float(2.6, 4);
  const failing = int(0, 2);
  const originX = [48, 124, 200];
  return (
    <>
      {originX.map((x, i) => (
        <g key={i} className={i === failing ? "a-blink" : undefined} style={i === failing ? phase(seconds * 1.6, 0) : undefined}>
          <rect className="fl" x={x - 32} y={40} width={64} height={84} rx={8} />
          {grid(1, 3, x - 24, 48, 48, 68, () => "fl lit")}
        </g>
      ))}
      <Link from={[48, 28]} to={[200, 28]} look="ln dash" />
      <Hop from={[48, 28]} to={[124, 28]} seconds={seconds} at={0} />
      <Hop from={[124, 28]} to={[200, 28]} seconds={seconds} at={0.5} />
      {originX.map((x, i) => <Link key={i} from={[x, 28]} to={[x, 40]} />)}
    </>
  );
};

export const cloudPubSub: MotifDraw = ({ int, float }) => {
  const seconds = float(2.4, 3.6);
  const subscribers = int(3, 5);
  const publishers = int(1, 3);
  const subscriberYs = spread(subscribers, 30, 122);
  const publisherYs = spread(publishers, 50, 102);
  return (
    <>
      <circle className="ln a-ripple" cx={116} cy={76} r={12} style={phase(seconds, 0.5)} />
      <circle className="hot" cx={116} cy={76} r={10} />
      {publisherYs.map((y, i) => (
        <g key={i}>
          <rect className="fl" x={16} y={y - 8} width={22} height={16} rx={4} />
          <Hop from={[40, y]} to={[104, 76]} seconds={seconds} at={i / publishers} />
        </g>
      ))}
      {subscriberYs.map((y, i) => (
        <g key={i}>
          <Link from={[126, 76]} to={[196, y]} />
          <circle className="fl lit a-blink" cx={206} cy={y} r={7} style={peak(seconds, 0.5, 0.95 + i * 0.01)} />
          <Hop from={[128, 76]} to={[196, y]} seconds={seconds} at={float(0, 0.04)} />
        </g>
      ))}
    </>
  );
};

export const cloudStorageTiers: MotifDraw = ({ int, float, pick }) => {
  const objects = int(4, 7);
  const tiers = [{ y: 24, look: "fl lit" }, { y: 62, look: "fl" }, { y: 100, look: "ln dash" }];
  return (
    <>
      {tiers.map((tier) => <rect key={tier.y} className={tier.look} x={14} y={tier.y} width={212} height={26} rx={6} />)}
      {range(objects).map((i) => {
        const x = 30 + (180 / objects) * i + float(0, 10);
        const drop = pick([38, 76]);
        return <Hop key={i} from={[x, 37]} to={[x, 37 + drop]} seconds={float(3.4, 5.4)} at={i / objects} look="hot" />;
      })}
    </>
  );
};

