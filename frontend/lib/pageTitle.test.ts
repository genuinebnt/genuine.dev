import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, pageTitle } from "./pageTitle";
import { DEFAULT_SITE_PROFILE } from "./siteProfile";

describe("pageTitle", () => {
  it("falls back to the default brand, never the hostname", () => {
    expect(pageTitle("404")).toBe("404 · Genuine's blog");
  });

  it("uses a configured brand when given", () => {
    expect(pageTitle("Offline", "Basil")).toBe("Offline · Basil");
  });

  it("keeps the site profile default in step with the tab-title default", () => {
    expect(DEFAULT_SITE_PROFILE.brand).toBe(DEFAULT_BRAND);
  });
});
