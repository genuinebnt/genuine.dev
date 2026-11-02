/**
 * Makes the footnote hovercards (the Notes → Hover setting, drawn in CSS) usable without a
 * mouse: a tap on a reference opens its card instead of jumping to the notes list, a tap
 * elsewhere closes it, and Esc dismisses a card opened by hover, focus or tap. Returns the cleanup.
 */
export function attachNoteHovercardControls(root: HTMLElement): () => void {
  const refs = () => Array.from(root.querySelectorAll<HTMLElement>("sup.footnote-ref"));
  const hoverMode = () => document.documentElement.dataset.notes === "hover";
  const touchOnly = () => window.matchMedia("(hover: none)").matches;

  const onClick = (e: MouseEvent) => {
    const sup = (e.target as Element | null)?.closest<HTMLElement>("sup.footnote-ref");
    if (!sup || !hoverMode() || !touchOnly()) return;
    e.preventDefault();
    const opening = !sup.classList.contains("open");
    refs().forEach((other) => other.classList.remove("open"));
    sup.classList.toggle("open", opening);
  };
  const onOutsideTap = (e: PointerEvent) => {
    if (!(e.target as Element | null)?.closest("sup.footnote-ref, .sidenote")) refs().forEach((sup) => sup.classList.remove("open"));
  };
  const onEscape = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    refs().forEach((sup) => {
      sup.classList.remove("open");
      // Hover and focus keep the card open on their own; this hides it until the pointer or focus leaves.
      sup.classList.add("dismissed");
    });
  };
  const undismiss = (e: Event) => (e.target as Element | null)?.closest("sup.footnote-ref")?.classList.remove("dismissed");

  root.addEventListener("click", onClick);
  root.addEventListener("pointerout", undismiss);
  root.addEventListener("focusout", undismiss);
  document.addEventListener("pointerdown", onOutsideTap);
  document.addEventListener("keydown", onEscape);
  return () => {
    root.removeEventListener("click", onClick);
    root.removeEventListener("pointerout", undismiss);
    root.removeEventListener("focusout", undismiss);
    document.removeEventListener("pointerdown", onOutsideTap);
    document.removeEventListener("keydown", onEscape);
  };
}
