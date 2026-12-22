"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * A place the AI tab can be shown: the side panel, the floating pane or the phone sheet. The tab itself is drawn once, into
 * `host`, by the workspace; whichever place is on screen takes the element in. Moving between them, or to another tab and
 * back, therefore keeps a finished answer and a half-typed question instead of asking and paying for them again.
 */
export function AiSlot({ host }: { host: HTMLElement }) {
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    place.current?.append(host);
  }, [host]);
  return <div ref={place} />;
}
