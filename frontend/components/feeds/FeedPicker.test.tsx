import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("links feeds by their public address in the server's HTML, never by the one the server itself uses", async () => {
  vi.stubEnv("API_INTERNAL_URL", "http://backend:3001");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "");
  const { FeedPicker } = await import("./FeedPicker");

  const html = renderToStaticMarkup(<FeedPicker rows={[{ kind: "all", label: "Everything", path: "/feed.xml", latest: [] }]} />);

  expect(html).toContain('href="/feed.xml"');
  expect(html).not.toContain("backend:3001");
});
