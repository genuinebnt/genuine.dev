"use client";

import LineIcon from "../ui/LineIcon";

/** The row that opened the panel went with its list and left the focus on nothing: the way back has it instead. */
function takeLostFocus(button: HTMLButtonElement | null) {
  if (button && document.activeElement === document.body) button.focus({ preventScroll: true });
}

/** The first line of a panel opened from the article's list, on a screen wide enough for a popover: back to that list. A phone's sheet has its own. */
export function PanelBack({ onBack }: { onBack: () => void }) {
  return (
    <button ref={takeLostFocus} type="button" className="rdl-back" aria-label="Back to Reading tools" onClick={onBack}>
      <LineIcon name="previous" size={14} /> Reading tools
    </button>
  );
}
