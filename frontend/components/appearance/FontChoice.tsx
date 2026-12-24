import { writeReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import { FONTS } from "../post/readingOptions";

/** The font of every page, articles included: one choice, wherever it is offered. */
export function FontChoice({ font: current }: { font: ReadingPrefs["fontFamily"] }) {
  return (
    <div className="rdr-opts">
      {FONTS.map((font) => (
        <button key={font.id} type="button" aria-pressed={current === font.id} onClick={() => writeReadingPrefs({ fontFamily: font.id })}>
          <b aria-hidden="true" style={{ fontFamily: font.face, letterSpacing: font.tracking }}>
            Aa
          </b>
          <span>{font.label}</span>
        </button>
      ))}
    </div>
  );
}
