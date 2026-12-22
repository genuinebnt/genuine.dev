import { describe, expect, it } from "vitest";
import { leavingTo, type ClickedLink, type LinkClick } from "./leaveGuard";

const here = new URL("https://blog.example/admin/edit/live-post");
const click: LinkClick = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const link = (href: string, extra: Partial<ClickedLink> = {}): ClickedLink => ({ href, target: null, download: false, ...extra });

describe("leavingTo", () => {
  it("names the page a plain click on another file would open", () => {
    expect(leavingTo(click, link("/admin/edit/other-post"), here)).toBe("/admin/edit/other-post");
  });

  it("lets through what keeps this page open: a new tab, a download, a place on this page", () => {
    expect(leavingTo({ ...click, metaKey: true }, link("/admin/library"), here)).toBeNull();
    expect(leavingTo({ ...click, button: 1 }, link("/admin/library"), here)).toBeNull();
    expect(leavingTo(click, link("/posts/live-post", { target: "_blank" }), here)).toBeNull();
    expect(leavingTo(click, link("/uploads/a.png", { download: true }), here)).toBeNull();
    expect(leavingTo(click, link("#heading"), here)).toBeNull();
    expect(leavingTo(click, link("/admin/edit/live-post?panel=ai"), here)).toBeNull();
  });

  it("leaves another site to the browser's own warning", () => {
    expect(leavingTo(click, link("https://elsewhere.example/page"), here)).toBeNull();
  });
});
