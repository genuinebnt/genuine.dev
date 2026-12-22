import { useEffect, useState } from "react";

/**
 * The width the page has: the window less a docked side panel (the body's padding). It is the number `@container room` measures,
 * for the script that has to decide the same things the stylesheet does.
 */
export function roomWidth(): number {
  const style = getComputedStyle(document.body);
  return document.body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

/** `roomWidth`, kept current: docking a panel changes it without the window resizing. 1440 until mounted, as on the server. */
export function useRoomWidth(): number {
  const [width, setWidth] = useState(1440);
  useEffect(() => {
    const observer = new ResizeObserver(() => setWidth(roomWidth()));
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
  return width;
}
