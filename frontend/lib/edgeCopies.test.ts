import { describe, expect, it } from "vitest";
import { mayBeKept } from "./edgeCopies";

const asked = (pathname: string, more = {}) => ({ method: "GET", pathname, search: "", signedIn: false, ...more });

describe("mayBeKept", () => {
  it("keeps the pages every reader gets alike", () => {
    for (const page of ["/", "/writing", "/writing/raft", "/series/raft/print", "/wiki/book/page"]) expect(mayBeKept(asked(page), true), page).toBe(true);
  });

  it("never keeps a page made for the signed-in owner", () => {
    expect(mayBeKept(asked("/writing", { signedIn: true }), true)).toBe(false);
  });

  it("leaves out the admin, addresses that hold a secret, and what changes by itself", () => {
    for (const page of ["/admin", "/admin/posts", "/r/token", "/newsletter/confirm/token", "/draft-preview", "/status", "/writings"]) expect(mayBeKept(asked(page), true), page).toBe(false);
  });

  it("leaves out a list narrowed down by its address, and anything but reading", () => {
    expect(mayBeKept(asked("/writing", { search: "?tag=rust" }), true)).toBe(false);
    expect(mayBeKept(asked("/writing", { method: "POST" }), true)).toBe(false);
  });

  it("keeps nothing while nobody can clear it", () => {
    expect(mayBeKept(asked("/writing"), false)).toBe(false);
  });
});
