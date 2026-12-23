/**
 * Ticking off the steps of a `:::steps` block. The page draws each number; here every number gets a button over it, and the line above
 * the list says how far the reader is. What is ticked stays in their browser and is sent nowhere.
 */

/** The ticked steps of each page, oldest page first, so the oldest are the ones forgotten. */
type Kept = [path: string, steps: string[]][];

const STORAGE_KEY = "stepsDone";
const PAGES_KEPT = 100;

function readKept(): Kept {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((page): page is Kept[number] => Array.isArray(page) && typeof page[0] === "string" && Array.isArray(page[1])) : [];
  } catch {
    return [];
  }
}

const doneOn = (path: string): Set<string> => new Set(readKept().find(([known]) => known === path)?.[1]);

function keep(path: string, done: ReadonlySet<string>) {
  const others = readKept().filter(([known]) => known !== path);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...others, ...(done.size > 0 ? [[path, [...done]]] : [])].slice(-PAGES_KEPT)));
  } catch {
    // A browser that keeps nothing still ticks for as long as the page is open.
  }
}

/** A step goes by its title, so a tick stays with it when others are added or moved; a title used again is numbered. */
function nameSteps(items: readonly HTMLElement[]): Map<HTMLElement, string> {
  const seen = new Map<string, number>();
  return new Map(
    items.map((item) => {
      const title = item.querySelector("h4")?.textContent?.trim() ?? "";
      const nth = (seen.get(title) ?? 0) + 1;
      seen.set(title, nth);
      return [item, nth === 1 ? title : `${title} #${nth}`];
    }),
  );
}

/** Makes the numbers under `root` tick, except in the editor's cards, where a step is written and not done. Returns the way to stop. */
export function attachSteps(root: HTMLElement): () => void {
  const blocks = [...root.querySelectorAll<HTMLElement>(".steps-wrap")].filter((block) => !block.closest(".nv-render"));
  if (blocks.length === 0) return () => undefined;
  const path = window.location.pathname;
  const itemsOf = (block: HTMLElement) => [...block.querySelectorAll<HTMLElement>(":scope > ol > li")];
  const names = nameSteps(blocks.flatMap(itemsOf));
  const done = doneOn(path);

  const detach = blocks.map((block) => {
    const items = itemsOf(block);
    const said = block.querySelector<HTMLElement>(".steps-top b");
    const count = said?.textContent ?? "";
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = "Start over";
    const ticks = items.map((item, at) => {
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "step-t";
      item.querySelector(".step-n")?.after(tick);
      tick.addEventListener("click", () => {
        const name = names.get(item)!;
        if (!done.delete(name)) done.add(name);
        keep(path, done);
        show();
      });
      return { item, tick, number: at + 1 };
    });

    function show() {
      let ticked = 0;
      for (const { item, tick, number } of ticks) {
        const isDone = done.has(names.get(item)!);
        ticked += Number(isDone);
        item.classList.toggle("done", isDone);
        tick.setAttribute("aria-pressed", String(isDone));
        tick.setAttribute("aria-label", `Step ${number}, ${isDone ? "done" : "not done"}`);
      }
      if (said) said.textContent = `${ticked} of ${items.length} done`;
      if (ticked > 0) said?.after(again);
      else again.remove();
    }

    again.addEventListener("click", () => {
      for (const item of items) done.delete(names.get(item)!);
      keep(path, done);
      show();
      // The button is gone, and the keyboard goes on where the reader starts again.
      ticks[0]?.tick.focus();
    });
    show();

    return () => {
      again.remove();
      if (said) said.textContent = count;
      for (const { item, tick } of ticks) {
        tick.remove();
        item.removeAttribute("class");
      }
    };
  });
  return () => detach.forEach((stop) => stop());
}
