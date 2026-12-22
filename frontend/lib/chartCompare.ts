/**
 * Comparing within a `:::chart`: picking a category measures every other one against it, bar by bar in the same series.
 * The server draws the chart whole; this only rewrites its numbers, so the bars never lie about the values.
 */

/** `14.1×`, `120×` where a decimal would say nothing (both as `times` in `chart.rs` writes them), and `0.17×` below one. */
export function times(ratio: number): string {
  const places = ratio >= 100 ? 1 : ratio >= 1 ? 10 : 100;
  return `${Math.round(ratio * places) / places || "<0.01"}×`;
}

const valuesOf = (group: Element) => [...group.querySelectorAll<HTMLElement>(".chart-bar")].map((bar) => Number(bar.dataset.n));

function attach(chart: HTMLElement): (() => void) | null {
  const groups = [...chart.querySelectorAll<HTMLElement>(".chart-group")];
  // Nothing can be measured against a zero.
  if (groups.length < 2 || groups.some((group) => valuesOf(group).some((value) => !(value > 0)))) return null;
  const numbers = [...chart.querySelectorAll<HTMLElement>(".chart-bar b")];
  const written = numbers.map((number) => number.textContent ?? "");
  const line = chart.querySelector<HTMLElement>(".chart-gap");
  const said = line?.innerHTML ?? "";
  if (line) {
    line.setAttribute("aria-live", "polite");
    line.innerHTML = `${said}<span class="chart-hint">Pick a name to compare with it</span>`;
  }
  const resting = line?.innerHTML ?? "";
  const undo = document.createElement("span");
  undo.className = "chart-hint";
  undo.textContent = "Pick it again to see the values";
  const names = groups.map((group) => group.querySelector<HTMLElement>(".chart-label")!);
  let picked = -1;

  function show(next: number) {
    picked = next;
    const base = next < 0 ? null : valuesOf(groups[next]);
    chart.toggleAttribute("data-comparing", base !== null);
    let at = 0;
    groups.forEach((group, i) => {
      group.classList.toggle("base", i === next);
      names[i].setAttribute("aria-pressed", String(i === next));
      valuesOf(group).forEach((value, series) => {
        numbers[at].textContent = base ? times(value / base[series]) : written[at];
        at += 1;
      });
    });
    if (!line) return;
    if (!base) line.innerHTML = resting;
    else {
      const name = document.createElement("b");
      name.textContent = names[next].textContent;
      line.replaceChildren("Every bar as a multiple of ", name, undo);
    }
  }

  names.forEach((name) => {
    name.setAttribute("role", "button");
    name.setAttribute("aria-pressed", "false");
    name.tabIndex = 0;
  });
  chart.toggleAttribute("data-compares", true);

  const onClick = (e: MouseEvent) => {
    const at = groups.findIndex((group) => group.contains(e.target as Node));
    if (at >= 0) show(at === picked ? -1 : at);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const at = names.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      show(at === picked ? -1 : at);
    } else if (e.key === "Escape" && picked >= 0) {
      e.stopPropagation();
      show(-1);
    }
  };
  chart.addEventListener("click", onClick);
  chart.addEventListener("keydown", onKeyDown);
  return () => {
    chart.removeEventListener("click", onClick);
    chart.removeEventListener("keydown", onKeyDown);
    show(-1);
    chart.removeAttribute("data-compares");
    if (line) line.innerHTML = said;
  };
}

export function attachChartCompare(root: HTMLElement): () => void {
  const stops = [...root.querySelectorAll<HTMLElement>("figure.chart")].map(attach);
  return () => stops.forEach((stop) => stop?.());
}
