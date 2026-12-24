"use client";

import "../styles/globals.scss";
import { useEffect, useLayoutEffect, useState } from "react";
import Festival from "../components/Festival";
import { StatusFrame } from "../components/status/StatusFrame";
import { reportBrowserError } from "../lib/errorBeacon";
import { keptFestivals } from "../lib/festival/kept";
import type { FestivalSettings } from "../lib/festivals";
import { pageTitle } from "../lib/pageTitle";
import { applyTheme, currentTheme } from "../lib/theme";

/**
 * Shown when the frame round every page fails: the header, the footer or the layout itself. Nothing of that frame is left, so this
 * brings its own and asks the server for nothing: colours and theme are the ones this browser kept.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const [festivals, setFestivals] = useState<FestivalSettings | null>(null);

  // The new `html` has none of what was written on the old one, and the script that wrote it may never have come.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = currentTheme().theme;
    applyTheme();
  }, []);
  useEffect(() => {
    setFestivals(keptFestivals());
    document.title = pageTitle("Something broke");
    console.error(error);
    reportBrowserError(error, "render");
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main id="main" className="shell">
          <StatusFrame
            fault="broken"
            tone="var(--bad)"
            eyebrow="Server error"
            title="Something broke on our side."
            lede="Nothing you did. It's logged; load the page again, or come back in a few minutes."
            code="500"
            codeCaption="server error"
            reference={error.digest ? `ref ${error.digest}` : undefined}
            actions={
              <>
                <button type="button" className="k-btn go" onClick={() => window.location.reload()}>Load again</button>
                {/* A whole new page, because the app that a link would stay in is what broke. */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" className="k-btn">Home</a>
              </>
            }
          />
        </main>
        {festivals && <Festival settings={festivals} />}
      </body>
    </html>
  );
}
