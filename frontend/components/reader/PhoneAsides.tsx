"use client";

import { useCompanionReady } from "../../hooks/useCompanionReady";
import { useHighlights } from "../../lib/highlights";
import { closeTopLayer } from "../../lib/layerHistory";
import { OPEN_COMPANION_EVENT } from "../../lib/navigation";
import { jumpToHighlight, leaveSheetFor } from "../../lib/jumpTo";
import { useReadingBar } from "../../lib/phone";
import { HighlightsPanel } from "../post/HighlightsPanel";

/**
 * What a phone's right-hand page has under the related articles (Refresh board 55): a question about the text, and what the reader
 * marked in it. A larger screen has both on the reading pill.
 */
export function PhoneAsides({ slug }: { slug: string }) {
  const phone = useReadingBar();
  const highlights = useHighlights();
  const canAsk = useCompanionReady();
  if (!phone) return null;
  return (
    <>
      {canAsk && (
        <section className="ly-pn rdr-ask">
          <h5 className="ly-pnh">
            <span>Ask this post</span>
          </h5>
          <button type="button" onClick={() => void closeTopLayer().then(() => window.dispatchEvent(new Event(OPEN_COMPANION_EVENT)))}>
            Ask a question about it
          </button>
        </section>
      )}
      {highlights.length > 0 && <HighlightsPanel slug={slug} className="ly-pn" onPick={(id) => leaveSheetFor(() => jumpToHighlight(id))} />}
    </>
  );
}
