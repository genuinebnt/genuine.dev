import { blockOf } from "../../../lib/agent/askedBlocks";
import { alike } from "../../../lib/agent/blockPlaces";
import BlockPicture from "./BlockPicture";
import { asAnother } from "./useBlockPlaces";

/** The other kinds a block could be, as small pictures: a press asks for the same thing as that one (`.as` of docs/redesign/ChatBlocks.html). */
export default function OrAs({ name, onPick }: { name: string; onPick: (kind: string) => void }) {
  return (
    <span className="cz-as" role="group" aria-label="Another kind of block">
      or as
      {alike(name).map((kind) => (
        <button key={kind} type="button" aria-label={`Make it a ${blockOf(kind)?.label ?? kind}`} data-tip={blockOf(kind)?.label} onClick={() => onPick(kind)}>
          <BlockPicture kind={kind} />
        </button>
      ))}
    </span>
  );
}

/** The same under an answer, for the blocks that stand in its text. */
export function WrittenAs({ names, onSay }: { names: readonly string[]; onSay: (text: string) => void }) {
  return (
    <div className="cz-written">
      {[...new Set(names)].map((name) => (
        <span key={name}>
          <b>{blockOf(name)?.label ?? name}</b>
          <OrAs name={name} onPick={(kind) => onSay(asAnother(name, kind))} />
        </span>
      ))}
    </div>
  );
}
