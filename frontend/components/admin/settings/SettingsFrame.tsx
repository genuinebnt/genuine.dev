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

export type SettingsSection = "site" | "appearance" | "home" | "reading" | "navigation" | "featured" | "topics" | "tags" | "redirects" | "feeds" | "history" | "writing" | "search" | "media" | "features" | "device" | "notice" | "time" | "insights" | "ai" | "newsletter" | "publish" | "deploy" | "comments" | "account" | "notifications" | "security" | "sample-content" | "backup" | "workflows" | "packs";

type SectionDef = { id: SettingsSection; group: "Site" | "Content" | "Services"; title: string; why: string; color: string };

/** The rail, in the board's order and copy (docs/redesign `Settings`). */
const SECTIONS: SectionDef[] = [
  { id: "site", group: "Site", title: "Profile and SEO", why: "Name, tagline, canonical domain, social card.", color: "var(--fnc)" },
  { id: "appearance", group: "Site", title: "Appearance", why: "Default theme family, accents readers can pick, fonts.", color: "var(--acc)" },
  { id: "home", group: "Site", title: "Home", why: "Which sections Home shows, their order and how Latest is drawn.", color: "var(--acc)" },
  { id: "reading", group: "Site", title: "Reading and motion", why: "What new readers start with, and how much the site moves.", color: "var(--acc)" },
  { id: "navigation", group: "Site", title: "Navigation", why: "Areas, tabs and header widgets.", color: "var(--acc)" },
  { id: "featured", group: "Site", title: "Featured", why: "Which articles Home features, and their order.", color: "var(--acc)" },
  { id: "topics", group: "Site", title: "Topics", why: "Colour, description and start-here posts.", color: "var(--grn)" },
  { id: "tags", group: "Site", title: "Tags", why: "Merge near-duplicates, rename, delete; old tag links keep working.", color: "var(--grn)" },
  { id: "redirects", group: "Site", title: "Redirects", why: "Old addresses that now lead somewhere else.", color: "var(--acc)" },
  { id: "feeds", group: "Site", title: "Feeds", why: "Summary or full text, how many items, topic and series feeds.", color: "var(--grn)" },
  { id: "history", group: "Site", title: "Settings history", why: "What changed, and when, with Undo for the latest change.", color: "var(--acc)" },
  { id: "writing", group: "Content", title: "Writing defaults", why: "Topic and template for new posts, how soon drafts save.", color: "var(--grn)" },
  { id: "search", group: "Site", title: "Search", why: "What is searched, words that mean the same, pinned results.", color: "var(--acc)" },
  { id: "notice", group: "Site", title: "Site notice", why: "A bar with an end date, and read-only mode while a deploy runs.", color: "var(--warn)" },
  { id: "time", group: "Site", title: "Time and dates", why: "Time zone, how a day is written, the clock, the first day of the week.", color: "var(--acc)" },
  { id: "insights", group: "Site", title: "Insights", why: "Which checks point things out on Articles, the Library and the admin home.", color: "var(--vio)" },
  { id: "features", group: "Site", title: "Features and words", why: "Turn the guestbook, short notes, glossary, newsletter and code runner on or off, and rename sections.", color: "var(--acc)" },
  { id: "device", group: "Site", title: "On this device", why: "How tight lists are and which cards the admin home shows, kept in this browser only.", color: "var(--acc)" },
  { id: "media", group: "Content", title: "Media", why: "Image size and quality, location data, alt text before publishing.", color: "var(--grn)" },
  { id: "sample-content", group: "Content", title: "Sample content", why: "Show or hide the demo posts, wiki and activity.", color: "var(--acc)" },
  { id: "backup", group: "Content", title: "Backup", why: "Copy all writing to a private GitHub repository.", color: "var(--grn)" },
  { id: "ai", group: "Services", title: "AI", why: "Provider, embeddings and where AI shows up.", color: "var(--vio)" },
  { id: "packs", group: "Services", title: "Packs and agents", why: "What the assistant is built from: its tools, agents and outside servers.", color: "var(--vio)" },
  { id: "workflows", group: "Services", title: "Workflows", why: "Routines the assistant runs on a schedule or when something happens.", color: "var(--vio)" },
  { id: "newsletter", group: "Services", title: "Newsletter", why: "Sender, double opt-in copy, notify on publish.", color: "var(--grn)" },
  { id: "publish", group: "Services", title: "Publish", why: "Mirror published posts and their code to a public repo.", color: "var(--grn)" },
  { id: "deploy", group: "Services", title: "Deploy", why: "Ship the latest master, roll back, watch the log.", color: "var(--grn)" },
  { id: "comments", group: "Services", title: "Analytics and comments", why: "Comments on or off, bot filter, analytics retention.", color: "var(--fnc)" },
  { id: "account", group: "Services", title: "Your account", why: "Change your passphrase, sign out everywhere.", color: "var(--bad)" },
  { id: "notifications", group: "Services", title: "Notifications", why: "Which events reach you, and by tray or email.", color: "var(--vio)" },
  { id: "security", group: "Services", title: "Security", why: "Audit log, rate limits and CSP reports.", color: "var(--bad)" },
];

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

  const suggestions = useMemo(() => SECTIONS.map((s) => ({ value: s.title, detail: s.group, keywords: [s.why] })), []);
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];
  const needle = query.trim().toLowerCase();
  const visible = SECTIONS.filter(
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
