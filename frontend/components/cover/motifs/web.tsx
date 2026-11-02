import { CX, CY, cycle, grid, range, row, vars, type MotifDraw } from "./draw";
import { at, box, leg, over, slotsFrom, type Point } from "./slots";

/** Packets going out and back on parallel rails (y offsets), so a round trip never overdraws itself. */
const OUT = -7;
const BACK = 7;

export const webRequest: MotifDraw = ({ int, float }) => {
  const tiers = int(3, 4);
  const seconds = float(5, 8);
  const hops = tiers - 1;
  const xs = range(tiers).map((i) => 30 + (i * 180) / hops);
  return (
    <>
      <line className="ln faint" x1={xs[0]} y1={CY + OUT} x2={xs[hops]} y2={CY + OUT} />
      <line className="ln faint dash" x1={xs[0]} y1={CY + BACK} x2={xs[hops]} y2={CY + BACK} />
      {xs.map((x, i) => box(x - 15, CY - 20, 30, 40, i === 0 ? "fl lit" : "fl", i))}
      {range(hops).map((i) => leg(i, [xs[i] + 15, CY + OUT], [xs[i + 1] - 15, CY + OUT], seconds, "hot", 3, `out${i}`))}
      {range(hops).map((i) => leg(hops + i, [xs[hops - i] - 15, CY + BACK], [xs[hops - i - 1] + 15, CY + BACK], seconds, "fl lit", 4, `back${i}`))}
      {over("on", slotsFrom(hops * 2, 5), seconds, (a, slot) => <rect key={slot} className={`fl lit ${a.className}`} style={a.style} x={xs[0] - 15} y={CY - 20} width={30} height={40} rx={10} />)}
    </>
  );
};

export const webSsrCsr: MotifDraw = ({ float }) => {
  const seconds = float(5, 8);
  const lane = (top: number, shell: number, slotOf: (column: number) => number, look: string) => (
    <>
      {box(20, top, 200, 46, "fl")}
      <rect className={`fl lit a-from-${shell}`} style={cycle(seconds)} x={28} y={top + 7} width={184} height={7} rx={3} />
      {range(3).map((column) => {
        const { className, style } = at("from", slotOf(column), seconds);
        return <rect key={column} className={`${look} ${className}`} style={style} x={28 + column * 62} y={top + 21} width={56} height={18} rx={4} />;
      })}
    </>
  );
  return (
    <>
      {lane(18, 1, () => 1, "fl lit")}
      {lane(78, 0, (column) => 2 + column, "fl lit")}
      {over("on", [0], seconds, (a, slot) => <rect key={slot} className={`fl dashbox ${a.className}`} style={a.style} x={20} y={18} width={200} height={46} rx={10} />)}
    </>
  );
};

export const webWebsocket: MotifDraw = ({ int, secs, float }) => {
  const messages = int(5, 8);
  const seconds = float(5, 8);
  const endpoints = (y: number) => (
    <>
      {box(10, y - 14, 18, 28, "fl", `l${y}`)}
      {box(212, y - 14, 18, 28, "fl lit", `r${y}`)}
      <line className="ln faint" x1={30} y1={y} x2={210} y2={y} />
    </>
  );
  return (
    <>
      {endpoints(40)}
      {range(messages).map((i) => {
        const forward = i % 2 === 0;
        const y = 40 + (forward ? -4 : 4);
        return <circle key={i} className="hot a-hop" cx={forward ? 32 : 208} cy={y} r={3} style={{ ...secs(1.2, 2.4), ...vars({ "--dx": `${forward ? 176 : -176}px`, "--dy": "0px" }) }} />;
      })}
      {endpoints(98)}
      {leg(0, [32, 94], [208, 94], seconds, "hot", 3, "ask1")}
      {leg(1, [208, 102], [32, 102], seconds, "fl lit", 3, "empty")}
      {leg(3, [32, 94], [208, 94], seconds, "hot", 3, "ask2")}
      {leg(4, [208, 102], [32, 102], seconds, "hot", 4, "news")}
    </>
  );
};

export const webOauth: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const app: Point = [44, 75];
  const auth: Point = [196, 36];
  const api: Point = [196, 114];
  const shift = (point: Point, dy: number): Point => [point[0], point[1] + dy];
  const actor = (point: Point, key: string) => box(point[0] - 18, point[1] - 14, 36, 28, "fl", key);
  const glow = (point: Point, slots: number[]) => over("on", slots, seconds, (a, slot) => <rect key={slot} className={`fl lit ${a.className}`} style={a.style} x={point[0] - 18} y={point[1] - 14} width={36} height={28} rx={9} />);
  return (
    <>
      <line className="ln faint" x1={app[0]} y1={app[1]} x2={auth[0]} y2={auth[1]} />
      <line className="ln faint" x1={app[0]} y1={app[1]} x2={api[0]} y2={api[1]} />
      {actor(app, "app")}{actor(auth, "auth")}{actor(api, "api")}
      {glow(auth, [1, 3])}{glow(app, [2, 4])}{glow(api, [5])}
      {leg(0, shift(app, -4), shift(auth, 6), seconds, "fl lit", 3.5, "redirect")}
      {leg(1, shift(auth, 10), shift(app, 6), seconds, "hot", 3, "code")}
      {leg(2, shift(app, -4), shift(auth, 6), seconds, "hot", 3, "exchange")}
      {leg(3, shift(auth, 10), shift(app, 6), seconds, "fl lit", 4.5, "token")}
      {leg(4, shift(app, 4), shift(api, -4), seconds, "fl lit", 4.5, "bearer")}
      {leg(5, shift(api, 4), shift(app, 8), seconds, "hot", 3, "data")}
    </>
  );
};

export const webJwt: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const widths = [int(26, 34), int(44, 52), 0];
  widths[2] = 100 - widths[0] - widths[1];
  const total = 164;
  const token = (y: number, keyPrefix: string, tampered: boolean) => {
    let cursor = 14;
    return widths.map((share, part) => {
      const width = (total * share) / 100 - 3;
      const x = cursor;
      cursor += width + 3;
      return (
        <g key={`${keyPrefix}${part}`}>
          {box(x, y, width, 22, part === 2 ? "fl lit" : "fl")}
          {over("on", [part], seconds, (a, slot) => <rect key={slot} className={`hot ${a.className}`} style={a.style} x={x} y={y} width={width} height={22} rx={6} />)}
          {tampered && part === 1 && <rect className="hot a-flip" style={cycle(0.7)} x={x} y={y} width={width} height={22} rx={6} />}
        </g>
      );
    });
  };
  return (
    <>
      {token(26, "good", false)}
      <circle className="hot a-from-3" style={cycle(seconds)} cx={210} cy={37} r={10} />
      {token(86, "bad", true)}
      <circle className="fl a-from-3" style={cycle(seconds)} cx={210} cy={97} r={10} />
      <path className="ln wide a-from-4" style={cycle(seconds)} d="M205 92 L215 102 M215 92 L205 102" />
    </>
  );
};

export const webSessionCookie: MotifDraw = ({ int, float }) => {
  const seconds = float(6, 9);
  const found = int(0, 3);
  const client: Point = [38, CY];
  const server: Point = [118, CY];
  const rowY = (index: number) => 36 + index * 24;
  return (
    <>
      <line className="ln faint" x1={client[0]} y1={CY} x2={server[0]} y2={CY} />
      {box(client[0] - 18, CY - 24, 36, 48, "fl")}
      {box(server[0] - 18, CY - 24, 36, 48, "fl")}
      {over("on", [4, 5], seconds, (a, slot) => <rect key={slot} className={`fl lit ${a.className}`} style={a.style} x={client[0] - 18} y={CY - 24} width={36} height={48} rx={10} />)}
      {range(4).map((i) => box(176, rowY(i) - 8, 48, 16, "fl", i))}
      {over("on", [1, 2], seconds, (a, slot) => <rect key={slot} className={`fl lit ${a.className}`} style={a.style} x={176} y={rowY(found) - 8} width={48} height={16} rx={5} />)}
      {leg(0, [client[0] + 18, CY - 4], [server[0] - 18, CY - 4], seconds, "hot", 3, "ask")}
      {leg(0, [client[0] + 18, CY + 6], [server[0] - 18, CY + 6], seconds, "fl lit", 4, "cookie")}
      {leg(1, [server[0] + 18, CY], [176, rowY(found)], seconds, "hot", 3, "lookup")}
      {leg(2, [176, rowY(found)], [server[0] + 18, CY], seconds, "fl lit", 3, "who")}
      {leg(3, [server[0] - 18, CY + 6], [client[0] + 18, CY + 6], seconds, "hot", 4, "page")}
    </>
  );
};

export const webCacheHeaders: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const browser = 32;
  const cdn = 120;
  const origin = 208;
  const y = 58;
  const tiers = [browser, cdn, origin];
  return (
    <>
      <line className="ln faint" x1={browser} y1={y} x2={origin} y2={y} />
      {tiers.map((x, i) => box(x - 17, y - 18, 34, 36, i === 1 ? "fl lit" : "fl", i))}
      {over("from", [2], seconds, (a) => <rect key="stored" className={`hot ${a.className}`} style={a.style} x={cdn - 9} y={y - 9} width={18} height={18} rx={4} />)}
      {box(cdn - 20, 100, 40, 7, "fl", "ttl-frame")}
      <rect className="hot a-grow" style={cycle(seconds)} x={cdn - 20} y={100} width={40} height={7} rx={3} />
      {leg(0, [browser + 17, y - 5], [cdn - 17, y - 5], seconds, "hot", 3, "miss1")}
      {leg(1, [cdn + 17, y - 5], [origin - 17, y - 5], seconds, "hot", 3, "fill")}
      {leg(2, [origin - 17, y + 5], [cdn + 17, y + 5], seconds, "fl lit", 4, "fresh")}
      {leg(3, [cdn - 17, y + 5], [browser + 17, y + 5], seconds, "fl lit", 4, "served1")}
      {leg(4, [browser + 17, y - 5], [cdn - 17, y - 5], seconds, "hot", 3, "again")}
      {leg(5, [cdn - 17, y + 5], [browser + 17, y + 5], seconds, "fl lit", 4, "hit")}
    </>
  );
};

export const webHttpVersions: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const requests = int(4, 5);
  const blockWidth = (200 - 4 * (requests - 1)) / requests;
  return (
    <>
      {row(requests, 20, 22, 200, 24, () => "fl", undefined, 4)}
      {range(requests).map((i) => (
        <rect key={i} className={`hot ${at("on", i, seconds).className}`} style={cycle(seconds)} x={20 + i * (blockWidth + 4)} y={22} width={blockWidth} height={24} rx={6} />
      ))}
      <line className="ln faint dash" x1={20} y1={66} x2={220} y2={66} />
      {range(requests).map((i) => (
        <g key={i}>
          <rect className="fl" x={20} y={78 + i * 11} width={200} height={7} rx={3} />
          <rect className="hot a-grow" style={cycle(seconds, 0.12 * i)} x={20} y={78 + i * 11} width={200} height={7} rx={3} />
        </g>
      ))}
    </>
  );
};

export const webLoadBalancer: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const servers = int(3, 5);
  const gap = 88 / (servers - 1);
  const serverY = (index: number) => 31 + index * gap;
  const balancer: Point = [88, CY];
  return (
    <>
      {box(balancer[0] - 18, CY - 18, 36, 36, "fl lit")}
      <line className="ln faint" x1={14} y1={CY} x2={balancer[0] - 18} y2={CY} />
      {range(servers).map((s) => (
        <g key={s}>
          <line className="ln faint" x1={balancer[0] + 18} y1={CY} x2={176} y2={serverY(s)} />
          {box(176, serverY(s) - 9, 46, 18, "fl")}
          {over("on", range(6).filter((slot) => slot % servers === s), seconds, (a, slot) => <rect key={slot} className={`fl lit ${a.className}`} style={a.style} x={176} y={serverY(s) - 9} width={46} height={18} rx={5} />)}
        </g>
      ))}
      {range(6).map((slot) => leg(slot, [16, CY], [balancer[0] - 18, CY], seconds, "fl lit", 3, `in${slot}`))}
      {range(6).map((slot) => leg(slot, [balancer[0] + 18, CY], [176, serverY(slot % servers)], seconds, "hot", 3, `out${slot}`))}
    </>
  );
};

export const webGraphql: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const fields = 6;
  const chosen = range(fields).filter(() => int(0, 2) > 0).slice(0, 4);
  const wanted = chosen.length >= 2 ? chosen : [1, 3];
  const rowY = (index: number) => 22 + index * 19;
  return (
    <>
      {range(fields).map((i) => (
        <g key={i}>
          {box(20, rowY(i), 70, 12, wanted.includes(i) ? "fl lit" : "fl")}
          {box(150, rowY(i), 70, 12, "fl dashbox")}
        </g>
      ))}
      {wanted.map((field, order) => (
        <g key={field}>
          {leg(order, [90, rowY(field) + 6], [150, rowY(field) + 6], seconds, "hot", 3, `ask${field}`)}
          <rect className={`hot ${at("from", order + 1, seconds).className}`} style={cycle(seconds)} x={150} y={rowY(field)} width={70} height={12} rx={4} />
        </g>
      ))}
    </>
  );
};

export const webCors: MotifDraw = ({ float }) => {
  const seconds = float(6, 9);
  const y = CY;
  return (
    <>
      {box(14, y - 26, 44, 52, "fl lit")}
      {box(182, y - 26, 44, 52, "fl")}
      <line className="ln faint" x1={60} y1={y} x2={180} y2={y} />
      <rect className={`gate ${at("until", 1, seconds).className}`} style={cycle(seconds)} x={116} y={y - 40} width={8} height={80} rx={3} />
      {leg(0, [62, y], [108, y], seconds, "hot", 3, "blocked")}
      {leg(1, [108, y], [62, y], seconds, "fl lit", 3, "refused")}
      {leg(2, [62, y - 5], [178, y - 5], seconds, "fl lit", 4, "options")}
      {leg(3, [178, y + 5], [62, y + 5], seconds, "fl lit", 4, "allowed")}
      {leg(4, [62, y - 5], [178, y - 5], seconds, "hot", 3, "request")}
      {leg(5, [178, y + 5], [62, y + 5], seconds, "hot", 3, "response")}
    </>
  );
};

export const webRateLimit: MotifDraw = ({ int, float }) => {
  const seconds = float(5, 8);
  const tokens = int(3, 4);
  const y = 50;
  return (
    <>
      <line className="ln faint" x1={12} y1={y} x2={228} y2={y} />
      {box(100, y - 24, 40, 48, "fl lit")}
      {grid(tokens, 1, 96, 96, 48, 12, () => "fl", undefined, 4)}
      {range(tokens).map((token) => {
        const gap = 4;
        const width = (48 - gap * (tokens - 1)) / tokens;
        return <rect key={token} className={`hot ${at("until", token, seconds).className}`} style={cycle(seconds)} x={96 + token * (width + gap)} y={96} width={width} height={12} rx={3} />;
      })}
      {range(6).map((slot) => (slot < tokens ? leg(slot, [12, y], [228, y], seconds, "hot", 3, `ok${slot}`) : leg(slot, [12, y], [94, y], seconds, "fl lit", 3, `drop${slot}`)))}
      {over("on", slotsFrom(tokens, 5), seconds, (a, slot) => <rect key={slot} className={`hot ${a.className}`} style={a.style} x={138} y={y - 24} width={4} height={48} rx={2} />)}
    </>
  );
};
