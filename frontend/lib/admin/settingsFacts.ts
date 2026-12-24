/**
 * What each Settings section reports about itself: the short status on its rail row and the few values it is most often opened
 * to check. The rail shows them; the ⌘K palette lists them under the section and searches them ("comments off").
 */

import { aiConnected } from "./aiModels";
import { adminGetAiSettings, adminGetEmbeddingSettings, adminNewsletterStats } from "./client";
import { getBackup, getSampleContent, type BackupSettings } from "./contentSafety";
import { fetchFestivals, fetchSiteTheme } from "../siteTheme";
import { FESTIVALS } from "../festivals";
import { fetchFeatured } from "../featured";
import { plural } from "../plural";
import { fetchMaintenance } from "../maintenance";
import { fetchSiteProfile } from "../siteProfile";
import { fetchTopics } from "../topic";
import type { SettingsSection } from "./settingsSections";

/** The short status each rail row carries on its right. */
export type RailFacts = {
  meta: Partial<Record<SettingsSection, string>>;
  /** The few values a section is most often opened to check, as quiet chips under its description. */
  values: Partial<Record<SettingsSection, string[]>>;
  /** Sections where something needs the owner, and what. */
  look: Partial<Record<SettingsSection, string>>;
};

export const NO_FACTS: RailFacts = { meta: {}, values: {}, look: {} };

function backupProblem({ repo, runs }: BackupSettings): string | null {
  if (!repo || !runs.some((run) => run.ok)) return "No backup yet";
  const latest = runs.find((run) => run.ok !== null);
  return latest?.ok === false ? "The last backup failed" : null;
}

export async function loadRailFacts(): Promise<RailFacts> {
  const [theme, festivals, topics, profile, featured, ai, embeddings, subscribers, sample, backup, maintenance] = await Promise.all([
    fetchSiteTheme(),
    fetchFestivals(),
    fetchTopics(),
    fetchSiteProfile(),
    fetchFeatured(),
    adminGetAiSettings().catch(() => null),
    adminGetEmbeddingSettings().catch(() => null),
    adminNewsletterStats().catch(() => null),
    getSampleContent().catch(() => null),
    getBackup().catch(() => null),
    fetchMaintenance().catch(() => null),
  ]);
  const noBackup = backup && backupProblem(backup);
  const socialLinks = [profile.github_enabled, profile.linkedin_enabled, profile.twitter_enabled].filter(Boolean).length;
  return {
    meta: {
      site: "site",
      appearance: `${theme.reader_families.length} themes`,
      festivals: festivals.on ? `${FESTIVALS.filter((festival) => festivals.seasons[festival].on).length} on` : "off",
      navigation: "header",
      featured: String(featured.length),
      topics: String(topics.length),
      ai: ai && aiConnected(ai) ? "on" : "off",
      newsletter: subscribers ? subscribers.confirmed.toLocaleString() : "",
      publish: "GitHub",
      comments: profile.comments_enabled ? "on" : "off",
      "sample-content": sample ? (sample.enabled ? "shown" : "hidden") : "",
      backup: backup ? (backup.repo ? (backup.schedule === "off" ? "manual" : backup.schedule) : "off") : "",
    },
    values: {
      site: [profile.brand, ...(socialLinks ? [plural(socialLinks, "link")] : [])],
      ai: ai && embeddings ? [ai.model, embeddings.model] : [],
    },
    look: { ...(noBackup && { backup: noBackup }), ...(maintenance?.closed && { notice: "The site is closed" }) },
  };
}
