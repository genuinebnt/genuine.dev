import type { Redrawn } from "../../../lib/agent/finished/drawings";
import { Rendered } from "../../editor/Rendered";

/** A changed drawing beside the one that stands in the post now, both drawn as the site draws them, so it is judged by looking at it. */
export default function RedrawnPair({ was, now }: Redrawn) {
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
