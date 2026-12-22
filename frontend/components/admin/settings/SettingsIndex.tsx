"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fieldProps } from "../../../lib/fieldKinds";
import { closeTopLayer } from "../../../lib/layerHistory";
import { findSettings } from "../../../lib/admin/settingsEntries";
import { NO_FACTS, type RailFacts } from "../../../lib/admin/settingsFacts";
import { sectionsMatching, SETTINGS_GROUPS, SETTINGS_SECTIONS, type SectionDef, type SettingsSection } from "../../../lib/admin/settingsSections";
import { useSettingsFacts } from "../../../lib/search/useSettingsFacts";
import Sheet from "../../ui/Sheet";

const sectionHref = (section: SettingsSection) => `/admin/settings/${section}`;

/**
 * Every Settings section on a phone (plan M13): the name on the left, what it is set to now on the right, an amber dot where
 * something needs a look. The search finds single settings as well as sections. The Settings page shows it as the page, and the
 * picker on each section in a sheet, which `onPick` closes before the page changes.
 */
export function SettingsIndex({ current, facts, onPick }: { current?: SettingsSection; facts: RailFacts; onPick?: (href: string) => void }) {
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const found = findSettings(query);
  const sections = sectionsMatching(query);

  useEffect(() => {
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "center" });
  }, []);

  const row = (href: string, name: string, value: string | undefined, section?: SectionDef) => {
    const look = section && facts.look[section.id];
    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={section && section.id === current ? "page" : undefined}
          onNavigate={(event) => {
            if (!onPick) return;
            event.preventDefault();
            onPick(href);
          }}
        >
          <b>{name}</b>
          <span>
            {look && <i role="img" aria-label={look} />}
            {value}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="set-nav" ref={list}>
      <label className="k-srch">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <input {...fieldProps("search")} type="search" placeholder="Find a setting…" aria-label="Find a setting" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {SETTINGS_GROUPS.map((group) => {
        const rows = sections.filter((section) => section.group === group);
        return (
          rows.length > 0 && (
            <section key={group} aria-label={group}>
              <h2 className="rail-gh">{group}</h2>
              <ul>{rows.map((section) => row(sectionHref(section.id), section.title, facts.meta[section.id], section))}</ul>
            </section>
          )
        );
      })}
      {found.length > 0 && (
        <section aria-label="Single settings">
          <h2 className="rail-gh">Single settings</h2>
          <ul>{found.map((entry) => row(`${sectionHref(entry.section)}#set-${entry.id}`, entry.label, SETTINGS_SECTIONS.find((section) => section.id === entry.section)?.title))}</ul>
        </section>
      )}
      {sections.length + found.length === 0 && <p role="status">No setting matches “{query.trim()}”.</p>}
    </div>
  );
}

/** Which section this is, and the way to the others: one row that opens the index over the page. */
export function SettingsPicker({ section: id }: { section: SettingsSection }) {
  const [open, setOpen] = useState(false);
  const facts = useSettingsFacts(open, true) ?? NO_FACTS;
  const router = useRouter();
  const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === id) ?? SETTINGS_SECTIONS[0];
  return (
    <>
      <button type="button" className="set-pick" aria-haspopup="dialog" aria-expanded={open} style={{ "--c": section.color } as CSSProperties} onClick={() => setOpen(true)}>
        <b>{section.title}</b>
        <span>· {section.group}</span>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Settings" className="set-nav-sheet">
        <SettingsIndex current={section.id} facts={facts} onPick={(href) => void closeTopLayer().then(() => router.push(href))} />
      </Sheet>
    </>
  );
}
