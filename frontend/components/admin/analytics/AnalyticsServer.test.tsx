import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Server } from "../../../lib/admin/analytics";
import { ServerKpis } from "./AnalyticsServer";

const data = {
  host: { cpus: 2 },
  now: {
    cpu_pct: 37.4,
    mem_used_bytes: 1_000_000_000,
    mem_total_bytes: 2_000_000_000,
    load: [0.5, 0.4, 0.3],
  },
  series: { cpu_pct: [10, 20], mem_pct: [50, 50], load: [0.5, 0.4], swap_pct: [] },
  requests: { steps: [], total: 0, errors: 0, avg_ms: 0, last_day: 0 },
} as unknown as Server;

describe("ServerKpis", () => {
  it("renders the CPU reading as a number, not as JSX source text", () => {
    const html = renderToStaticMarkup(createElement(ServerKpis, { data }));
    expect(html).not.toContain("CountUp");
    expect(html).not.toContain("&lt;");
    expect(html).toMatch(/<strong>37%<\/strong>/);
  });
});
