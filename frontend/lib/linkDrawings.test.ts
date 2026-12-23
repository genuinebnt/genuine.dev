// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { attachPlayers } from "./diagramPlayer";
import { attachFollowers } from "./followText";
import { linkDrawings } from "./linkDrawings";

const box = (id: string, label: string) => `<g data-part="node-${id}"><rect stroke="var(--vio)"></rect><text>${label}</text></g>`;
const step = (lights: string, words: string, on: boolean) => `<div class="pl-line${on ? " on" : ""}" data-lights="${lights}"><b>STEP</b><span>${words}</span></div>`;

const ARTICLE = `
  <h2>Before</h2><p id="far">A worker of another section.</p><h2>Jobs</h2>
  <p id="first">The API fills the <code>queue</code>. A <a href="#x">worker</a> empties it, and a worker rests.</p>
  <figure class="pl" data-count="2" tabindex="0">
    <div class="pl-stage"><div class="flow"><div class="fig-strip"><svg>${box("api", "API")}${box("queue", "Queue, max 100")}${box("worker", "Worker")}<g data-part="edge-api-queue"></g></svg></div></div></div>
    <div class="pl-say">${step("node-api edge-api-queue node-queue", "The API fills the queue.", true)}${step("node-queue node-worker", "A worker empties the queue.", false)}</div>
    <div class="pl-foot"><button class="pl-back"></button><button class="pl-next"></button><button class="pl-play">Play</button><button class="pl-restart"></button><span class="n"></span><button class="pl-tick now" data-index="0"></button><button class="pl-tick" data-index="1"></button></div>
  </figure>`;

const FOLLOWING = `
  <h2>Jobs</h2>
  <div class="along"><div class="al-stage"><figure class="flow"><div class="fig-strip"><svg>${box("api", "API")}${box("queue", "Queue")}</svg></div></figure></div>
    <p class="al-step" data-lights="node-api">The API writes a job.</p><p class="al-step" data-lights="node-queue">The queue keeps it.</p></div>`;

let detach: () => void = () => undefined;
function article(html = ARTICLE) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  const before = root.innerHTML;
  const [unlink, stop, stopFollowing] = [linkDrawings(root), attachPlayers(root), attachFollowers(root)];
  detach = () => {
    stopFollowing();
    stop();
    unlink();
    root.remove();
  };
  const all = (query: string) => [...root.querySelectorAll<HTMLElement>(query)];
  return { root, before, unlink, all, lit: () => all("[data-lit]").map((part) => part.dataset.part), pressed: () => all('.dw[aria-pressed="true"]').map((word) => word.textContent) };
}

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  // jsdom lays nothing out; everything counts as shown.
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
  globalThis.CSS ??= {} as typeof CSS;
  CSS.escape ??= (value: string) => value;
});
afterEach(() => detach());

describe("linkDrawings", () => {
  it("marks the first free mention of each box in its own section, in code too, but not inside a link", () => {
    const { all } = article();
    expect(all(".dw").map((word) => word.textContent)).toEqual(["API", "queue", "worker"]);
    expect(all("#far .dw, a .dw")).toEqual([]);
  });
  it("lights the box of a tapped word, and the words of a tapped box, one at a time", () => {
    const { all, lit, pressed } = article();
    all(".dw")[1].click();
    expect(lit()).toEqual(["node-queue"]);
    all('[data-part="node-api"] text')[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(lit()).toEqual(["node-api"]);
    expect(pressed()).toEqual(["API"]);
    document.body.click();
    expect(lit()).toEqual([]);
  });
  it("lights what a step is about, boxes, arrows and words, and all of it again on Restart", () => {
    const { all, lit, pressed } = article();
    all(".pl-next")[0].click();
    expect(lit()).toEqual(["node-queue", "node-worker"]);
    expect(pressed()).toEqual(["queue", "worker"]);
    all(".pl-restart")[0].click();
    expect([lit(), pressed()]).toEqual([[], []]);
  });
  it("goes back to what is being read when a tapped word of a drawing that follows its text is let go", () => {
    const { all, lit } = article(FOLLOWING);
    const read = lit();
    const other = all(".dw").find((word) => !read.includes(word.dataset.box))!;
    other.click();
    expect(lit()).toEqual([other.dataset.box]);
    document.body.click();
    expect(lit()).toEqual(read);
  });
  it("leaves the article as it was when it is taken off", () => {
    const { root, before, unlink } = article();
    unlink();
    expect(root.innerHTML).toBe(before);
  });
});
