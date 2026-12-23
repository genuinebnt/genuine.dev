// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { attachVideos } from "./videoBlocks";

const VIDEO = `<figure class="video" data-video="dQw4w9WgXcQ"><a class="vid-play" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"><svg></svg></a><figcaption><b>B-tree splits</b><small>YouTube</small></figcaption></figure>`;

describe("attachVideos", () => {
  beforeEach(() => {
    document.body.innerHTML = VIDEO;
  });
  const press = (init: MouseEventInit = {}) => {
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
    document.querySelector(".vid-play svg")?.dispatchEvent(event);
    return event;
  };

  it("puts the player in place of the button once it is pressed", () => {
    attachVideos(document.body);
    expect(document.querySelector("iframe")).toBeNull();
    press();
    const player = document.querySelector("iframe");
    expect(player?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1");
    expect(player?.title).toBe("B-tree splits");
    expect(document.querySelector(".vid-play")).toBeNull();
  });

  it("starts where the address says", () => {
    document.querySelector<HTMLElement>(".video")!.dataset.start = "90";
    attachVideos(document.body);
    press();
    expect(document.querySelector("iframe")?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&start=90");
  });

  it("leaves a press meant for a new tab to the link", () => {
    attachVideos(document.body);
    document.body.addEventListener("click", (event) => event.preventDefault(), { once: true });
    press({ metaKey: true });
    expect(document.querySelector("iframe")).toBeNull();
  });
});
