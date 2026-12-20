import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_LAYOUT, framePreview } from "./siteLayout";

describe("framePreview", () => {
  it("gives the Reading column its full width on a window that fits it", () => {
    const wide = { ...DEFAULT_SITE_LAYOUT, reading_column: 880 };
    const text = framePreview(wide, 1920).read.find((block) => block.role === "text");
    expect(text?.width).toBe(880);
  });

  it("shrinks the text, not the rails, when the window is narrower than the frame", () => {
    const layout = { ...DEFAULT_SITE_LAYOUT, reading_column: 880 };
    const blocks = framePreview(layout, 1280).read;
    expect(blocks.find((block) => block.role === "text")!.width).toBeLessThan(880);
    expect(blocks.filter((block) => block.role === "rail").every((block) => block.width >= 244)).toBe(true);
  });

  it("drops the rail the setting hides from the article frame", () => {
    const contentsOnly = { ...DEFAULT_SITE_LAYOUT, post_rails: "contents-only" as const };
    expect(framePreview(contentsOnly).read.filter((block) => block.role === "rail")).toHaveLength(1);
    expect(framePreview({ ...DEFAULT_SITE_LAYOUT, post_rails: "none" }).read).toHaveLength(1);
  });

  it("caps panel and plain pages at Index pages and centres them", () => {
    const layout = { ...DEFAULT_SITE_LAYOUT, index_pages: 1180 };
    const [plain] = framePreview(layout, 1512).plain;
    expect(plain.width).toBe(1180 - 80);
    expect(plain.left).toBe((1512 - 1180) / 2 + 40);
  });

  it("lets the middle of a panel page take what the rails leave", () => {
    const [left, centre, right] = framePreview(DEFAULT_SITE_LAYOUT, 1512).panels;
    expect(left.width + centre.width + right.width + 2 * 20 + 2 * 40).toBeCloseTo(1512);
  });
});
