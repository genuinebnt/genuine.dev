import { expect, it } from "vitest";
import { FRAME_PARAM, frameAddress } from "./themeFrame";

// `next.config.mjs` allows a page in a frame by this name, and takes one without a value for not there.
it("gives the name that allows the frame a value", () => {
  expect(new URL(frameAddress("/writing", "christmas", "2026-12-24"), "http://site").searchParams.get(FRAME_PARAM)).toBeTruthy();
});
