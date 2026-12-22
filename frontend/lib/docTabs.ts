/** Opens one tab of a `:::tabs` block and closes the others. */
export function openTab(tab: HTMLElement) {
  const wrap = tab.closest(".tabs-wrap");
  if (!wrap) return;
  const tabs = [...wrap.querySelectorAll<HTMLElement>(".tab")];
  tabs.forEach((other) => {
    other.classList.toggle("active", other === tab);
    other.setAttribute("aria-selected", String(other === tab));
    other.tabIndex = other === tab ? 0 : -1;
  });
  wrap.querySelectorAll(".tab-panel").forEach((panel, index) => panel.classList.toggle("active", index === tabs.indexOf(tab)));
}
