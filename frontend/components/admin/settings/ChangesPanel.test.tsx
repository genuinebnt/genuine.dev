import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AiFeaturesView } from "../../../lib/admin/client";
import { ChangesPanel } from "./ChangesPanel";

const features = (over: Partial<AiFeaturesView> = {}): AiFeaturesView => ({
  features: [],
  monthly_cap_cents: 500,
  selection_only: false,
  section_with_block: false,
  guest_per_ip_per_hour: 20,
  guest_monthly_percent: 25,
  journal_keep_days: 30,
  setting_changes_per_day: 30,
  settings_without_card: false,
  reference_searches_per_day: 20,
  web_searches_per_day: 40,
  glossary_weekly: false,
  ...over,
});

const render = (over?: Partial<AiFeaturesView>) =>
  renderToStaticMarkup(createElement(ChangesPanel, { features: features(over), onChange: () => {} }));

describe("the Changes the assistant makes panel", () => {
  it("shows the stored keep time, the daily limit and the switch, off by default", () => {
    const html = render();
    expect(html).toContain('id="journal-days-input"');
    expect(html).toMatch(/id="journal-days-input"[^>]*value="30"/);
    expect(html).toMatch(/id="setting-daily-input"[^>]*value="30"/);
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*aria-label="Turn on and tell me"/);
  });

  it("shows the switch on when the owner turned it on, and says a run that read strangers' text still asks", () => {
    const html = render({ settings_without_card: true, journal_keep_days: 90 });
    expect(html).toMatch(/aria-checked="true"/);
    expect(html).toMatch(/id="journal-days-input"[^>]*value="90"/);
    expect(html).toContain("still asks");
  });
});
