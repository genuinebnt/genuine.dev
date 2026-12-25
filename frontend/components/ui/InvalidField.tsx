"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { invalidFieldWords } from "@/lib/invalidField";
import { placeTip, type TipPlacement } from "@/lib/select";
import ErrorNote from "./ErrorNote";

type Field = HTMLInputElement | HTMLTextAreaElement;
const NOTE_ID = "k-invalid";

/**
 * The site's words in place of the browser's bubble when a form is sent with a field empty or half typed. Heard at the document, so a
 * form only has to say `required` or `type="email"`. It goes as soon as the field changes or is left.
 */
export function InvalidField() {
  const [shown, setShown] = useState<{ field: Field; words: string } | null>(null);
  const [placement, setPlacement] = useState<TipPlacement | null>(null);
  const note = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onInvalid = (event: Event) => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      // Every field that is wrong says so, in order: the first one is the one to go to.
      if (field.form?.querySelector("input:invalid, textarea:invalid") !== field) return;
      field.focus();
      setShown({ field, words: invalidFieldWords(field) });
    };
    document.addEventListener("invalid", onInvalid, true);
    return () => document.removeEventListener("invalid", onInvalid, true);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const { field } = shown;
    const hide = () => setShown(null);
    field.setAttribute("aria-invalid", "true");
    field.setAttribute("aria-describedby", NOTE_ID);
    field.addEventListener("input", hide);
    field.addEventListener("blur", hide);
    return () => {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
      field.removeEventListener("input", hide);
      field.removeEventListener("blur", hide);
    };
  }, [shown]);

  useLayoutEffect(() => {
    const tip = note.current;
    if (!shown || !tip) return;
    // Going to the field may scroll the page, and the note goes along.
    const place = () => {
      const { width, height } = tip.getBoundingClientRect();
      setPlacement(placeTip({ target: shown.field.getBoundingClientRect(), tip: { width, height }, viewport: { width: window.innerWidth, height: window.innerHeight } }));
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [shown]);

  if (!shown) return null;
  return createPortal(
    <div ref={note} id={NOTE_ID} className="k-tip" style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, visibility: placement ? "visible" : "hidden" }}>
      <ErrorNote>{shown.words}</ErrorNote>
    </div>,
    document.body,
  );
}
