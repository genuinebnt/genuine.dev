"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

/**
 * The site's Google Fonts stylesheet, added without blocking the first paint.
 *
 * A `<link rel="stylesheet">` in the head holds rendering until a stylesheet from another origin has
 * been fetched, which on a slow connection is most of the wait for the first paint. The text already
 * shows in the fallback fonts (`display=swap`), so the stylesheet is added by a script instead (a link
 * created by script never blocks rendering), with a plain link inside `<noscript>` for readers without script.
 * Written into the HTML stream like the theme boot script, for the same reason and once per page (see `ThemeBootScript`).
 */
export default function FontStylesheet({ href, nonce }: { href: string; nonce?: string }) {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return (
      <>
        <script id="font-stylesheet" nonce={nonce} dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(href)};document.head.appendChild(l)})()` }} />
        <noscript>
          <link rel="stylesheet" href={href} />
        </noscript>
      </>
    );
  });
  return null;
}
