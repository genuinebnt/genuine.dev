"use client";

import { useEffect, useState } from "react";

/** The window's size in CSS pixels, kept current. 1440 × 900 until mounted, so the server and the first client render agree. */
export function useViewport(): { width: number; height: number } {
  const [size, setSize] = useState({ width: 1440, height: 900 });
  useEffect(() => {
    const sync = () => setSize((current) => (current.width === window.innerWidth && current.height === window.innerHeight ? current : { width: window.innerWidth, height: window.innerHeight }));
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  return size;
}
