"use client";

import { useCallback } from "react";
import { lookAt } from "../../lib/editor/secondLook";
import { mendPicture, type Picture, type PictureTools } from "../../lib/editor/threePictures";
import { pictureOf } from "./drawing/pictureOf";
import type { EditorSession } from "./useEditorSession";

/** What came of showing the model its own drawing. */
export type Look =
  /** A table, a timeline or a chart: the browser lays those out, and no arrow in them can point the wrong way. */
  | { name: "not-needed" }
  /** The model reads no pictures, or the look failed. */
  | { name: "not-done"; why: string }
  | { name: "fine" }
  | { name: "mended"; found: string[] }
  | { name: "found"; found: string[] };

export type Looked = { picture: Picture; look: Look };

/** Shows the model the drawing it described, and has it put right what a reader would trip over. A look that fails costs nothing but the look. */
export function useSecondLook({ aiSeesPictures, askWithPictures, ask }: EditorSession, tools: PictureTools) {
  return useCallback(
    async (picture: Picture, source: string, abandoned: () => boolean): Promise<Looked> => {
      if (picture.kind !== "flow" && picture.kind !== "sequence") return { picture, look: { name: "not-needed" } };
      if (!aiSeesPictures) return { picture, look: { name: "not-done", why: "The model in Settings → AI reads no pictures" } };
      try {
        const png = await pictureOf(picture.block);
        if (!png) return { picture, look: { name: "not-done", why: "This browser could not make a picture of it" } };
        if (abandoned()) return { picture, look: { name: "not-done", why: "" } };
        const found = await lookAt((instruction, text) => askWithPictures(instruction, text, [png]), source);
        if (!found) return { picture, look: { name: "not-done", why: "The answer could not be read" } };
        if (found.length === 0) return { picture, look: { name: "fine" } };
        if (abandoned()) return { picture, look: { name: "found", found } };
        const mended = await mendPicture(ask, picture, found, source, tools);
        return mended && mended.block !== picture.block ? { picture: mended, look: { name: "mended", found } } : { picture, look: { name: "found", found } };
      } catch {
        return { picture, look: { name: "not-done", why: "The AI did not answer" } };
      }
    },
    [aiSeesPictures, askWithPictures, ask, tools],
  );
}
