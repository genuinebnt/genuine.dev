"use client";

import { PART, msText } from "../../../../lib/admin/speed";
import { slowHalf, useRightNow, type RightNow } from "../../../../lib/speed/rightNow";
import type { Parts } from "../../../../lib/speed/visit";
import Panel from "../Panel";
import { KeyItem, PartsBar } from "./PartsBar";

/** The reading as the parts of a wait, so it draws like every other one. */
export const nowParts = (now: NonNullable<RightNow["now"]>): Parts => ({ connecting: 0, code: 0, drawing: 0, ...now });

/** Which half it is, in a sentence with the numbers behind it. */
export function NowSentence(right: RightNow) {
  const { now, usual } = right;
  if (!now) return null;
  const slow = slowHalf(right);
  const answered = now.server + now.database;
  if (slow === "server")
    return (
      <>
        <b>It is the server.</b> {now.database * 2 > answered ? `The database takes ${msText(now.database)}${usual ? `, usually ${msText(usual.database)}` : ""}.` : `It takes ${msText(answered)}${usual ? `, usually ${msText(usual.server + usual.database)}` : ""}.`}
      </>
    );
  if (slow === "network")
    return (
      <>
        <b>It is the network.</b> One trip to the server takes {msText(now.network)}
        {usual && `, usually ${msText(usual.network)}`}.
      </>
    );
  return (
    <>
      <b>Both as usual.</b> {Math.round((now.network / Math.max(1, now.network + answered)) * 100)}% of the wait is the distance to the server.
    </>
  );
}

/** The two halves of a question asked just now, from this browser. */
export default function SpeedNow() {
  const right = useRightNow();
  const { now } = right;
  return (
    <Panel title="Right now" note="this browser" className="spd-now">
      {now ? (
        <>
          <div className="spd-halves">
            <div>
              <b>{msText(now.network)}</b>
              <KeyItem color={PART.network.color} name="Network" />
            </div>
            <div>
              <b>{msText(now.server + now.database)}</b>
              <KeyItem color={PART.server.color} name="Server" />
            </div>
          </div>
          <PartsBar parts={nowParts(now)} top={now.network + now.server + now.database} />
          <p>
            <NowSentence {...right} />
          </p>
        </>
      ) : (
        <p>Asking the server…</p>
      )}
    </Panel>
  );
}
