import type { Redrawn } from "../../../lib/agent/finished/drawings";
import type { CallDescription } from "../../../lib/agent/memory";
import type { ToolCall } from "../../../lib/agent/wire";
import { Rendered } from "../../editor/Rendered";
import Disclosure from "../../ui/Disclosure";
import { useRedrawn } from "./useRedrawn";

/** A changed drawing beside the one that stands in the post now, both drawn as the site draws them, so it is judged by looking at it. */
function RedrawnPair({ was, now }: Redrawn) {
  return (
    <div className="ag-drawn">
      {was && (
        <figure aria-label="The drawing now">
          <figcaption className="k-cap">Now</figcaption>
          <Rendered markdown={was} proposed />
        </figure>
      )}
      <figure aria-label="The new drawing">
        <figcaption className="k-cap">New</figcaption>
        <Rendered markdown={now} proposed />
      </figure>
    </div>
  );
}

/**
 * What a change that waits for the owner would do, in its card: said in words, a drawing as a drawing, and the words that go beside the
 * words that come. How a drawing is written says little to look at, so that is one press away.
 */
export default function WhatChanges({ call, said, className }: { call: ToolCall; said: CallDescription; /** What the card calls its paragraphs. */ className: string }) {
  const drawings = useRedrawn(call);
  const words = said.diff && (
    <p className={className} aria-label="The change">
      {said.diff.map((part, index) =>
        part.op === "keep" ? (
          <span key={index}>{part.text}</span>
        ) : (
          <span key={index} className={part.op === "del" ? "ai-del" : "ai-ins"}>
            {part.text}
          </span>
        ),
      )}
    </p>
  );
  return (
    <>
      {said.detail && call.tool !== said.detail && <p className={className}>{said.detail}</p>}
      {drawings.map((drawing, index) => (
        <RedrawnPair key={index} {...drawing} />
      ))}
      {words && (drawings.length > 0 ? <Disclosure title="What it is written as">{words}</Disclosure> : words)}
    </>
  );
}
