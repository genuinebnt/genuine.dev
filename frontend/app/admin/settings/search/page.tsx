"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import SettingsList, { SettingsRow } from "../../../../components/admin/settings/SettingsList";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Switch } from "../../../../components/admin/settings/controls";
import IconButton from "../../../../components/ui/IconButton";
import { Select } from "../../../../components/ui/Select";
import { adminList, failureReason } from "../../../../lib/admin/client";
import { useAdopt } from "../../../../hooks/useAdopt";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import {
  DEFAULT_SEARCH_SETTINGS,
  fetchSearchSettings,
  isSynonymWord,
  saveSearchSettings,
  type SearchSettings,
} from "../../../../lib/searchSettings";

const KINDS: { key: keyof SearchSettings["scope"]; label: string; help: string }[] = [
  { key: "posts", label: "Posts", help: "Articles, including series parts." },
  { key: "wiki", label: "Wiki", help: "Wiki chapters." },
  { key: "til", label: "TIL notes", help: "Short notes." },
];

const RemoveIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="m4 4 8 8M12 4l-8 8" />
  </svg>
);

/** Settings → Search (docs/redesign board 27, M210): what reader search covers, synonyms and pinned results. */
export default function SearchSettingsPage() {
  const [saved, setSaved] = useState<SearchSettings>(DEFAULT_SEARCH_SETTINGS);
  const [draft, setDraft] = useState<SearchSettings>(DEFAULT_SEARCH_SETTINGS);
  const [pages, setPages] = useState<{ value: string; label: string }[]>([]);
  const [term, setTerm] = useState("");
  const [means, setMeans] = useState("");
  const [query, setQuery] = useState("");
  const [slug, setSlug] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adopt = useAdopt(saved, setSaved, setDraft);
  useSiteChanges(["settings"], () => fetchSearchSettings().then(adopt));
  const reload = useCallback(() => {
    void fetchSearchSettings().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => {
    void adminList().then(
      (items) => setPages(items.filter((item) => item.status === "published").map((item) => ({ value: item.slug, label: item.title }))),
      () => setPages([]),
    );
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSearchSettings(draft);
      setSaved(draft);
    } catch (err) {
      setError(failureReason(err, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, draft),
    saving,
    error,
    onSave: save,
    onDiscard: () => setDraft(saved),
  });

  const canAddSynonym = isSynonymWord(term) && isSynonymWord(means);
  const canAddPin = query.trim() !== "" && slug !== "";
  const titleOf = (value: string) => pages.find((page) => page.value === value)?.label ?? value;

  return (
    <SettingsFrame section="search">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>What is searched</span>
        </h5>
        {KINDS.map(({ key, label, help }) => (
          <SettingField
            key={key}
            id={`search-${key}`}
            label={label}
            help={help}
            changed={draft.scope[key] !== saved.scope[key]}
            onReset={() => setDraft((current) => ({ ...current, scope: { ...current.scope, [key]: saved.scope[key] } }))}
          >
            <Switch on={draft.scope[key]} label={label} onChange={(on) => setDraft((current) => ({ ...current, scope: { ...current.scope, [key]: on } }))} />
          </SettingField>
        ))}
        <span className="k-help">Pages such as About are always searched. Turning a kind off hides it from search and ⌘K; its own pages stay reachable.</span>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Words that mean the same</span>
          {isChanged(saved, draft, "synonyms") && <span className="set-sub">unsaved</span>}
        </h5>
        <SettingsList
          items={draft.synonyms}
          rowKey={(item) => `${item.term}=${item.means}`}
          haystack={(item) => `${item.term} ${item.means}`}
          noun="synonyms"
          empty={{ title: "No synonyms yet", text: "Say that “pg” also finds “postgres”." }}
        >
          {(item) => (
            <SettingsRow
              meta={
                <IconButton
                  size="sm"
                  label={`Remove ${item.term} = ${item.means}`}
                  onClick={() => setDraft((current) => ({ ...current, synonyms: current.synonyms.filter((other) => other !== item) }))}
                >
                  <RemoveIcon />
                </IconButton>
              }
            >
              <span className="set-name mono">{item.term}</span>
              <span aria-hidden="true">also finds</span>
              <span className="set-name mono">{item.means}</span>
            </SettingsRow>
          )}
        </SettingsList>
        <div className="k-lab">Add a synonym</div>
        <SettingField id="synonym-term" label="When someone types" labelFor="synonym-term-input" wide>
          <input {...fieldProps("code")} id="synonym-term-input" className="k-inp mono" placeholder="pg" value={term} onChange={(event) => setTerm(event.target.value)} />
        </SettingField>
        <SettingField id="synonym-means" label="Also find" labelFor="synonym-means-input" wide>
          <input {...fieldProps("code")} id="synonym-means-input" className="k-inp mono" placeholder="postgres" value={means} onChange={(event) => setMeans(event.target.value)} />
        </SettingField>
        <div className="ct-acts">
          <button
            type="button"
            className="set-btn p"
            disabled={!canAddSynonym}
            onClick={() => {
              setDraft((current) => ({ ...current, synonyms: [...current.synonyms, { term: term.trim(), means: means.trim() }] }));
              setTerm("");
              setMeans("");
            }}
          >
            Add synonym
          </button>
        </div>
        <span className="k-help">One word on each side. It works one way: “pg” finds “postgres”, not the other way round.</span>
      </section>

      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Pinned results</span>
          {isChanged(saved, draft, "pins") && <span className="set-sub">unsaved</span>}
        </h5>
        <SettingsList
          items={draft.pins}
          rowKey={(item) => `${item.query}=${item.slug}`}
          haystack={(item) => `${item.query} ${titleOf(item.slug)}`}
          noun="pinned results"
          empty={{ title: "Nothing pinned", text: "Put a page first when someone searches exactly a phrase." }}
        >
          {(item) => (
            <SettingsRow
              meta={
                <IconButton
                  size="sm"
                  label={`Unpin ${titleOf(item.slug)} for ${item.query}`}
                  onClick={() => setDraft((current) => ({ ...current, pins: current.pins.filter((other) => other !== item) }))}
                >
                  <RemoveIcon />
                </IconButton>
              }
            >
              <span className="set-name mono">{item.query}</span>
              <span aria-hidden="true">→</span>
              <span className="set-name">{titleOf(item.slug)}</span>
            </SettingsRow>
          )}
        </SettingsList>
        <div className="k-lab">Pin a result</div>
        <SettingField id="pin-query" label="When someone searches" labelFor="pin-query-input" wide>
          <input {...fieldProps("search")} id="pin-query-input" className="k-inp" placeholder="getting started" maxLength={60} value={query} onChange={(event) => setQuery(event.target.value)} />
        </SettingField>
        <SettingField id="pin-slug" label="Show first" wide>
          <Select ariaLabel="Show first" value={slug} onChange={setSlug} options={pages} placeholder="Choose a published page" />
        </SettingField>
        <div className="ct-acts">
          <button
            type="button"
            className="set-btn p"
            disabled={!canAddPin}
            onClick={() => {
              setDraft((current) => ({ ...current, pins: [...current.pins, { query: query.trim(), slug }] }));
              setQuery("");
              setSlug("");
            }}
          >
            Pin result
          </button>
        </div>
        <span className="k-help">Matches the whole query, ignoring capitals and extra spaces. The pinned page comes first even if its kind is switched off above.</span>
      </section>
      <ResetSection section="search" name="Search" onDone={reload} />
    </SettingsFrame>
  );
}
