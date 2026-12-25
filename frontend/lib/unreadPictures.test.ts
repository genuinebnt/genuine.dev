// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { markUnreadPictures } from "./unreadPictures";

let stop = () => {};
afterEach(() => stop());

const picture = () => document.body.appendChild(document.createElement("img"));

describe("markUnreadPictures", () => {
  it("marks a picture that cannot be loaded, wherever it stands", () => {
    stop = markUnreadPictures(document);
    const broken = picture();
    broken.dispatchEvent(new Event("error"));
    expect(broken.hasAttribute("data-unread")).toBe(true);
  });

  it("takes the mark away when another address loads", () => {
    stop = markUnreadPictures(document);
    const mended = picture();
    mended.dispatchEvent(new Event("error"));
    mended.dispatchEvent(new Event("load"));
    expect(mended.hasAttribute("data-unread")).toBe(false);
  });

  it("leaves other elements alone", () => {
    stop = markUnreadPictures(document);
    const script = document.body.appendChild(document.createElement("script"));
    script.dispatchEvent(new Event("error"));
    expect(script.hasAttribute("data-unread")).toBe(false);
  });
});
