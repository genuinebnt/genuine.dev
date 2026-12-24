import { describe, expect, it } from "vitest";
import { crumbSteps } from "./breadcrumbs";

describe("crumbSteps", () => {
  const writing = { label: "Writing", href: "/writing" };

  it("runs from the area through the trail to the page, which is not a link", () => {
    const steps = crumbSteps(writing, [{ label: "Rust", href: "/topics/rust" }, { label: "Async", href: "/series/async" }], "Pinning");
    expect(steps.map((s) => s.label)).toEqual(["Writing", "Rust", "Async", "Pinning"]);
    expect(steps.map((s) => s.href)).toEqual(["/writing", "/topics/rust", "/series/async", null]);
  });

  it("drops trail steps that have no label, such as a post with no topic", () => {
    expect(crumbSteps(writing, [{ label: "", href: "/topics/" }], "Post").map((s) => s.label)).toEqual(["Writing", "Post"]);
  });

  it("starts at the page when there is no area", () => {
    expect(crumbSteps(null, [], "Overview")).toEqual([{ label: "Overview", href: null }]);
  });

  it("ends at the area while the page has not said its name", () => {
    expect(crumbSteps({ label: "Home", href: "/" }, [], undefined)).toEqual([{ label: "Home", href: "/" }]);
  });
});
