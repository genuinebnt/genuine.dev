import { describe, expect, it } from "vitest";
import { dockAvailable } from "./dock";

describe("dockAvailable", () => {
  it("is offered on admin pages, where the chat is not the page itself", () => {
    expect(dockAvailable("/admin")).toBe(true);
    expect(dockAvailable("/admin/library")).toBe(true);
    expect(dockAvailable("/admin/edit/some-post")).toBe(true);
  });

  it("is not offered on the Assistant pages or the sign-in page", () => {
    expect(dockAvailable("/admin/assistant")).toBe(false);
    expect(dockAvailable("/admin/assistant/memory")).toBe(false);
    expect(dockAvailable("/admin/login")).toBe(false);
  });
});
