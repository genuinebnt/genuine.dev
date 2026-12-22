// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { askAbout, leaveAsked } from "./askAbout";
import { pageContext, setContextRemoved } from "./context";
import { takeDockRequest } from "./dock";

const day = { id: "day:2026-12-24", label: "24 December", text: "Nothing is planned on 24 December.", outside: false };
const image = { id: "image:/a.png", label: "a.png", text: "The image a.png.", outside: false };

afterEach(() => leaveAsked("/elsewhere"));

describe("askAbout", () => {
  it("opens the panel with the question drafted and the thing handed over", () => {
    askAbout(day, "Which draft fits this day?");
    expect(takeDockRequest()).toEqual({ draft: "Which draft fits this day?" });
    expect(pageContext()?.text).toBe(day.text);
  });

  it("is about one thing at a time, and gives a removed one again when it is asked about again", () => {
    askAbout(day, "?");
    askAbout(image, "?");
    expect(pageContext()?.text).toBe(image.text);
    setContextRemoved(image.id, true);
    expect(pageContext()?.text).toBeUndefined();
    askAbout(image, "?");
    expect(pageContext()?.text).toBe(image.text);
  });

  it("says when the thing holds words the owner did not write", () => {
    askAbout(day, "?");
    expect(pageContext()?.outside).toBe(false);
    askAbout({ ...image, outside: true }, "?");
    expect(pageContext()?.outside).toBe(true);
  });

  it("stops handing the thing over once its page is left", () => {
    askAbout(day, "?");
    leaveAsked(window.location.pathname);
    expect(pageContext()?.text).toBe(day.text);
    leaveAsked("/admin/settings/ai");
    expect(pageContext()?.text).toBeUndefined();
  });
});
