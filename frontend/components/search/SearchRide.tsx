"use client";

import { ProgressLine } from "../ui/ProgressLine";

/** Where the one who travels waits before anything is typed, how far they come, in percent, and the letters that take them most of the way. */
const WAITS = 5;
const FAR = 92;
const LETTERS = 11;

/** The progress line under ⌘K's box, for what a theme sends along it as a reader types. The box has colours of its own there, so on a plain day it is not shown. */
export function SearchRide({ typed }: { typed: number }) {
  return <ProgressLine edge className="sp-ride" percent={WAITS + (FAR - WAITS) * (1 - Math.exp(-typed / LETTERS))} />;
}
