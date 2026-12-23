"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import {
  DEFAULT_SITE_FEATURES,
  DEFAULT_SITE_WORDS,
  MAX_WORD_LENGTH,
  saveSiteFeatures,
  saveSiteWords,
  type SiteFeatures,
  type SiteWords,
} from "../../../../lib/siteFeatures";
import { fetchSiteFeatures, fetchSiteWords } from "../../../../lib/siteTheme";

type Switchable = { key: keyof SiteFeatures; label: string; shows: string };

const FEATURES: Switchable[] = [
  { key: "guestbook", label: "Guestbook", shows: "The /guestbook page and its form. Notes already left stay in Admin → Guestbook." },
  { key: "til", label: "Short notes", shows: "/til, its notes and feed, and the tab in the Library. Existing notes are kept." },
  { key: "glossary", label: "Glossary", shows: "/glossary and the dotted terms inside posts." },
  { key: "newsletter", label: "Newsletter sign-up", shows: "The form in the footer, on Home and after a finished post, and the email part of the Follow page. Links in emails already sent keep working." },
  { key: "code_runner", label: "Code runner", shows: "The Run button under code that can run. The sandbox still has to be set up on the server." },
];

/** Features that already have a switch where they are configured; listed here so this page names every optional part. */
const ELSEWHERE: { label: string; shows: string; href: string; where: string }[] = [
  { label: "Comments", shows: "Under posts and short notes.", href: "/admin/settings/comments", where: "Analytics and comments" },
  { label: "Wiki", shows: "The Wiki tab, its books and pages.", href: "/admin/settings/navigation", where: "Navigation" },
  { label: "Ask", shows: "Ask cards and answers for readers.", href: "/admin/settings/ai", where: "AI" },
];

const WORDS: { key: keyof SiteWords; label: string; help: string }[] = [
  { key: "writing", label: "Articles", help: "The first tab in the header, and Articles in titles and breadcrumbs. A name typed in Navigation still wins." },
  { key: "til", label: "Short notes", help: "The /til page title, its back link and the Library tab." },
  { key: "guestbook", label: "Guestbook", help: "The /guestbook page title and the admin tab." },
];

type Draft = { features: SiteFeatures; words: SiteWords };
const DEFAULTS: Draft = { features: DEFAULT_SITE_FEATURES, words: DEFAULT_SITE_WORDS };

/** Settings → Features and words (docs/redesign board 29, M297 and M298). */
export default function FeaturesSettingsPage() {
  const [saved, setSaved] = useState<Draft>(DEFAULTS);
  const [draft, setDraft] = useState<Draft>(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void Promise.all([fetchSiteFeatures(), fetchSiteWords()]).then(([features, words]) => {
      setSaved({ features, words });
      setDraft({ features, words });
    });
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      if (countChanges(saved.features, draft.features) > 0) await saveSiteFeatures(draft.features);
      if (countChanges(saved.words, draft.words) > 0) await saveSiteWords(draft.words);
      setSaved(draft);
    } catch (err) {
      setError(failureReason(err, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved.features, draft.features) + countChanges(saved.words, draft.words),
    saving,
    error,
    onSave: save,
    onDiscard: () => setDraft(saved),
  });

  const setFeature = (key: keyof SiteFeatures, on: boolean) => setDraft((c) => ({ ...c, features: { ...c.features, [key]: on } }));
  const setWord = (key: keyof SiteWords, value: string) => setDraft((c) => ({ ...c, words: { ...c.words, [key]: value } }));

  return (
    <SettingsFrame section="features">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Features</span>
        </h5>
        {FEATURES.map(({ key, label, shows }) => (
          <SettingField
            key={key}
            id={`feature-${key}`}
            label={label}
            help={shows}
            changed={isChanged(saved.features, draft.features, key)}
            onReset={() => setFeature(key, saved.features[key])}
          >
            <Switch on={draft.features[key]} label={label} onChange={(on) => setFeature(key, on)} />
          </SettingField>
        ))}
        {ELSEWHERE.map(({ label, shows, href, where }) => (
          <SettingField key={label} id={`feature-${label.toLowerCase()}`} label={label} help={`${shows} Switched in ${where}.`}>
            <Link className="k-btn xs" href={href}>
              Open {where}
            </Link>
          </SettingField>
        ))}
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Words</span>
        </h5>
        {WORDS.map(({ key, label, help }) => (
          <SettingField
            key={key}
            id={`word-${key}`}
            label={label}
            labelFor={`word-${key}-input`}
            help={help}
            changed={isChanged(saved.words, draft.words, key)}
            onReset={() => setWord(key, saved.words[key])}
          >
            <input
              {...fieldProps("text")}
              id={`word-${key}-input`}
              className="k-inp"
              maxLength={MAX_WORD_LENGTH}
              value={draft.words[key]}
              onChange={(event) => setWord(key, event.target.value)}
            />
          </SettingField>
        ))}
      </section>
      <ResetSection section="features" name="Features and words" onDone={reload} />
    </SettingsFrame>
  );
}
