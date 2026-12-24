import { formulaHtml } from "./formula";
import { patientLoad } from "./patientLoad";

type Katex = typeof import("katex")["default"];

let katex: Katex | null = null;

/** KaTeX, loaded the first time something needs it: most posts have no maths. Its stylesheet is imported by `DocInteractive`. */
export async function loadKatex(): Promise<Katex> {
  katex ??= (await patientLoad(() => import("katex"))).default;
  return katex;
}

/** Draws `tex` into `into`: at once when KaTeX is here already, else the TeX itself stands until it is. */
export function drawFormula(into: HTMLElement, tex: string, display: boolean): void {
  const draw = (by: Katex) => {
    into.innerHTML = formulaHtml(by, tex, display);
  };
  if (katex) {
    draw(katex);
    return;
  }
  into.textContent = tex;
  void loadKatex().then(draw, () => undefined);
}

/** What keeps `tex` from being drawn, in KaTeX's words, or `null`. */
export async function formulaProblem(tex: string): Promise<string | null> {
  const by = await loadKatex();
  try {
    by.renderToString(tex, { throwOnError: true });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message.replace(/^KaTeX parse error: /, "") : "It can't be drawn";
  }
}
