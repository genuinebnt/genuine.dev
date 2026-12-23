import type { EditableField } from "../../lib/editor/checks";
import { fieldId, sectionOfField } from "../../lib/editor/documentSettings";
import { openFold } from "./Fold";

/** Opens the section of the inspector a control is in and puts the focus on it. Its tab must be on screen already. */
export function showSetting({ id, section }: { id: string; section: string | null }) {
  if (section) openFold(section);
  window.setTimeout(() => {
    // On a phone the sheet shows the form while the wide screen's panel keeps a hidden copy of it.
    const copies = [...document.querySelectorAll<HTMLElement>(`#${CSS.escape(id)}`)];
    const target = copies.find((copy) => copy.getClientRects().length > 0) ?? copies[0];
    target?.focus({ preventScroll: true });
    // A section that is still unfolding has no height yet, so the setting is brought to the middle once it has.
    const unfolding = target?.closest(".ed-fold-o")?.getAnimations() ?? [];
    void Promise.allSettled(unfolding.map((animation) => animation.finished)).then(() => target?.scrollIntoView({ block: "center" }));
  }, 0);
}

export const showField = (field: EditableField) => showSetting({ id: fieldId(field), section: sectionOfField(field) });
