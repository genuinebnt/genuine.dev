"use client";

import { useEffect, useState } from "react";
import { roomWidth } from "../lib/room";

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
