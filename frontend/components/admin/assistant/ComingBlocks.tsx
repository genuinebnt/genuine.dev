import BlockPicture from "./BlockPicture";
import type { Coming } from "./useBlockPlaces";

/**
 * A place for each block asked for that is still to come, with what its kind looks like (`.place.wait` of docs/redesign/ChatBlocks.html).
 * While another one waits for the owner's answer it is a line, so the one to answer stays in view.
 */
export default function ComingBlocks({ coming }: { coming: readonly Coming[] }) {
  return coming.map(({ key, name, label, now }) => (
    <div key={key} className={`ag-pd ag-place wait${now ? "" : " later"}`} role="status">
      <div className="h">
        <span>{label}</span>
        <small>{now ? "drawing" : "comes next"}</small>
      </div>
      {now && <BlockPicture kind={name} />}
    </div>
  ));
}
