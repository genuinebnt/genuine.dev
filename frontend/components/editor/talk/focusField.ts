import type { Editor } from "@tiptap/core";

/** Puts the keyboard in the field of the box that is open, or is about to be. */
export const focusField = (editor: Editor) => requestAnimationFrame(() => editor.view.dom.querySelector<HTMLInputElement>(".it-in input")?.focus({ preventScroll: true }));

/** With a mouse the keyboard is at hand; on a touch screen it would cover what is asked about. */
export const isMouse = () => window.matchMedia("(pointer: fine)").matches;
