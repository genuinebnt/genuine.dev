import { expect, it } from "vitest";
import { earlyWords } from "./earlyWords";

const press = (key: string, held: { metaKey?: boolean } = {}) => ({ key, metaKey: false, ctrlKey: false, altKey: false, ...held });

it("leaves every key to the page until search is asked for", () => {
  expect(earlyWords().take(press("t"))).toBe(false);
});

it("keeps what is typed while the box is on its way, corrections included", () => {
  const early = earlyWords();
  early.begin();
  for (const key of ["r", "u", "t", "Backspace", "s", "t", " "]) expect(early.take(press(key))).toBe(true);
  expect(early.hand()).toBe("rust ");
});

it("keeps the words when search is asked for a second time", () => {
  const early = earlyWords();
  early.begin();
  early.take(press("a"));
  early.begin();
  expect(early.hand()).toBe("a");
});

it("leaves the browser its own shortcuts", () => {
  const early = earlyWords();
  early.begin();
  expect(early.take(press("r", { metaKey: true }))).toBe(false);
  expect(early.hand()).toBe("");
});

it("gives the keys back to the page once the words are handed over", () => {
  const early = earlyWords();
  early.begin();
  early.hand();
  expect(early.take(press("t"))).toBe(false);
});
