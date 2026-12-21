"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConfirm } from "../../ui/ConfirmDialog";
import { Typeahead } from "../../ui/Typeahead";
import { useDraftSummary } from "./draft";
import SaveBar from "./SaveBar";
import {
  adminGetAiSettings,
  adminGetEmbeddingSettings,
  adminNewsletterStats,
  type AiProviderKind,
} from "../../../lib/admin/client";
import { getBackup, getSampleContent } from "../../../lib/admin/contentSafety";
import { fetchSiteTheme } from "../../../lib/siteTheme";
import { fetchFeatured } from "../../../lib/featured";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { fetchTopics } from "../../../lib/topic";
import { SETTINGS_SECTIONS, type SettingsSection } from "../../../lib/admin/settingsSections";

const PROVIDER_LABEL: Record<AiProviderKind, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  gemini: "Gemini",
  "openai-compatible": "Compatible",
};

/** The short status each rail row carries on its right. */
type RailFacts = {
  meta: Partial<Record<SettingsSection, string>>;
  /** The few values a section is most often opened to check, as quiet chips under its description. */
  values: Partial<Record<SettingsSection, string[]>>;
};

async function loadRailFacts(): Promise<RailFacts> {
  const [theme, topics, profile, featured, ai, embeddings, subscribers, sample, backup] = await Promise.all([
    fetchSiteTheme(),
    fetchTopics(),
    fetchSiteProfile(),
    fetchFeatured(),
    adminGetAiSettings().catch(() => null),
    adminGetEmbeddingSettings().catch(() => null),
    adminNewsletterStats().catch(() => null),
    getSampleContent().catch(() => null),
    getBackup().catch(() => null),
  ]);
  const socialLinks = [profile.github_enabled, profile.linkedin_enabled, profile.twitter_enabled].filter(Boolean).length;
  return {
    meta: {
      site: "site",
      appearance: `${theme.reader_families.length} themes`,
      navigation: "header",
      featured: String(featured.length),
      topics: String(topics.length),
      ai: ai?.api_key_masked ? "on" : "off",
      newsletter: subscribers ? subscribers.confirmed.toLocaleString() : "",
      publish: "GitHub",
      comments: profile.comments_enabled ? "on" : "off",
      "sample-content": sample ? (sample.enabled ? "shown" : "hidden") : "",
      backup: backup ? (backup.repo ? (backup.schedule === "off" ? "manual" : backup.schedule) : "off") : "",
    },
    values: {
      site: [profile.brand, ...(socialLinks ? [`${socialLinks} link${socialLinks === 1 ? "" : "s"}`] : [])],
      ai: ai && embeddings ? [PROVIDER_LABEL[ai.provider], embeddings.model] : [],
    },
  };
}

export type SettingsTile = { label: string; value: ReactNode; small?: ReactNode; hot?: boolean; color?: string };

/**
 * The one Settings page (docs/redesign `Settings`): the head, the rail of sections and
 * the section's own panels. A section page renders its panels as `children` and may add
 * head tiles and a right-hand `aside`.
 */
export default function SettingsFrame({
  section,
  tiles = [],
  aside,
  children,
}: {
  section: SettingsSection;
  tiles?: SettingsTile[];
  aside?: ReactNode;
  children: ReactNode;
}) {
  const [facts, setFacts] = useState<RailFacts>({ meta: {}, values: {} });
  const [query, setQuery] = useState("");
  const router = useRouter();
  const confirm = useConfirm();
  const { changes, saving, error, unsaved, saveAll, discardAll } = useDraftSummary();
  const unsavedRef = useRef(unsaved);
  useEffect(() => {
    unsavedRef.current = unsaved;
  }, [unsaved]);

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (unsavedRef.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, []);

  // ⌘S / Ctrl+S saves what the bar counts, instead of the browser's "save page".
  useEffect(() => {
    if (!unsaved) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveAll().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unsaved, saveAll]);

  async function leaveFor(event: React.MouseEvent, href: string) {
    if (!unsavedRef.current) return;
    event.preventDefault();
    const leave = await confirm({
      title: "Leave without saving?",
      body: "This section has changes that are not saved yet.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
      danger: true,
    });
    if (leave) router.push(href);
  }

  useEffect(() => {
    void loadRailFacts().then(setFacts);
  }, []);

  const suggestions = useMemo(() => SETTINGS_SECTIONS.map((s) => ({ value: s.title, detail: s.group, keywords: [s.why] })), []);
  const current = SETTINGS_SECTIONS.find((s) => s.id === section) ?? SETTINGS_SECTIONS[0];
  const needle = query.trim().toLowerCase();
  const visible = SETTINGS_SECTIONS.filter(
    (s) => !needle || s.title.toLowerCase().includes(needle) || s.why.toLowerCase().includes(needle),
  );
  const groups = (["Site", "Content", "Services"] as const)
    .map((group) => ({ group, rows: visible.filter((s) => s.group === group) }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="ly-page set-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb" style={{ "--c": current.color } as CSSProperties}>
            <span>Settings</span>
            <i>/</i>
            <span>{current.title}</span>
          </div>
          <h1 className="ly-h1">Settings</h1>
        </div>
        {tiles.length > 0 && (
          <div className="ly-tiles">
            {tiles.map((tile) => (
              <div
                key={tile.label}
                className={`ly-tl${tile.hot ? " hot" : ""}`}
                style={tile.color ? ({ "--c": tile.color } as CSSProperties) : undefined}
              >
                <em>{tile.label}</em>
                <strong>{tile.value}</strong>
                {tile.small && <small>{tile.small}</small>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className={`ly-lay${aside ? "" : " two"}`}>
        <aside className="ly-lp rail" aria-label="Settings sections">
          <div className="rail-head">
            <div className="rail-h">Settings</div>
            <Typeahead
              className="rail-in"
              placeholder="Find a setting…"
              aria-label="Find a setting"
              value={query}
              onChange={setQuery}
              items={suggestions}
              recentScope="settings"
            />
          </div>
          <div className="rail-list">
            {groups.map(({ group, rows }) => (
              <div key={group} className="rail-g">
                <div className="rail-gh">
                  <span>{group}</span>
                  <span>{rows.length}</span>
                </div>
                {rows.map((row) => (
                  <Link
                    key={row.id}
                    href={`/admin/settings/${row.id}`}
                    className={`rail-row${row.id === section ? " on" : ""}`}
                    aria-current={row.id === section ? "page" : undefined}
                    onClick={(event) => void leaveFor(event, `/admin/settings/${row.id}`)}
                  >
                    <span className="rail-top">
                      <span className="rail-t">{row.title}</span>
                      <span className="rail-m">{facts.meta[row.id] ?? ""}</span>
                    </span>
                    <span className="rail-why">{row.why}</span>
                    {(facts.values[row.id]?.length ?? 0) > 0 && (
                      <span className="rail-vals">
                        {facts.values[row.id]?.map((value) => (
                          <span key={value} className="rail-val">
                            {value}
                          </span>
                        ))}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </aside>
        <div className="ly-cp">
          {children}
          {(unsaved || saving) && <SaveBar changes={changes} saving={saving} error={error} onSave={() => void saveAll().catch(() => {})} onDiscard={discardAll} />}
        </div>
        {aside && <aside className="ly-rp">{aside}</aside>}
      </div>
    </div>
  );
}
