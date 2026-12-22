"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { Select } from "../../../../components/ui/Select";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import { fetchTopics, type Topic } from "../../../../lib/topic";
import {
  DEFAULT_WRITING_DEFAULTS,
  fetchWritingDefaults,
  saveWritingDefaults,
  TEMPLATE_LIMIT,
  SPELLCHECK_LANGUAGES,
  type Autosave,
  type SpellcheckLanguage,
  type WritingDefaults,
} from "../../../../lib/writingDefaults";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { useAdopt } from "../../../../hooks/useAdopt";

const NO_TOPIC = "";
const AUTOSAVE: { value: Autosave; label: string }[] = [
  { value: "2.5", label: "2.5 s" },
  { value: "5", label: "5 s" },
  { value: "10", label: "10 s" },
];

/** Settings → Writing defaults (docs/redesign board 27, M213). */
export default function WritingSettingsPage() {
  const [saved, setSaved] = useState<WritingDefaults>(DEFAULT_WRITING_DEFAULTS);
  const [draft, setDraft] = useState<WritingDefaults>(DEFAULT_WRITING_DEFAULTS);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adopt = useAdopt(saved, setSaved, setDraft);
  useSiteChanges(["settings"], () => fetchWritingDefaults().then(adopt));
  const reload = useCallback(() => {
    void fetchWritingDefaults().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => void fetchTopics().then(setTopics), []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveWritingDefaults(draft);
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

  const reset = <K extends keyof WritingDefaults>(key: K) => setDraft((current) => ({ ...current, [key]: saved[key] }));

  return (
    <SettingsFrame section="writing">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>New posts</span>
        </h5>
        <SettingField
          id="writing-topic"
          label="Starts in topic"
          help="A new post gets this topic. The next part of a series keeps its series' topic."
          changed={isChanged(saved, draft, "default_topic")}
          onReset={() => reset("default_topic")}
        >
          <Select
            ariaLabel="Starts in topic"
            value={draft.default_topic ?? NO_TOPIC}
            onChange={(value) => setDraft((current) => ({ ...current, default_topic: value === NO_TOPIC ? null : value }))}
            options={[{ value: NO_TOPIC, label: "No topic" }, ...topics.map((topic) => ({ value: topic.key, label: topic.label }))]}
          />
        </SettingField>
        <SettingField
          id="writing-template"
          label="Template"
          labelFor="writing-template-input"
          help="Markdown a new post's body starts with, for example the headings you always use. Empty starts blank."
          wide
          changed={isChanged(saved, draft, "new_post_template")}
          onReset={() => reset("new_post_template")}
        >
          <textarea {...areaProps("code")}
            id="writing-template-input"
            className="k-inp mono set-area"
            rows={6}
            maxLength={TEMPLATE_LIMIT}
            value={draft.new_post_template}
            placeholder={"## Context\n\n## What I tried\n"}
            onChange={(event) => setDraft((current) => ({ ...current, new_post_template: event.target.value }))}
          />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Editor</span>
        </h5>
        <SettingField
          id="writing-autosave"
          label="Drafts save after"
          help="How long after your last keystroke a draft that already exists saves itself. A new post waits for its first ⌘S; live and scheduled posts wait for Update."
          changed={isChanged(saved, draft, "autosave")}
          onReset={() => reset("autosave")}
        >
          <Segmented value={draft.autosave} options={AUTOSAVE} label="Drafts save after" onChange={(autosave) => setDraft((current) => ({ ...current, autosave }))} />
        </SettingField>
        <SettingField
          id="writing-smart-quotes"
          label="Smart quotes"
          help="Straight quotes become curly as you type. Code blocks keep straight ones."
          changed={isChanged(saved, draft, "smart_quotes")}
          onReset={() => reset("smart_quotes")}
        >
          <Switch on={draft.smart_quotes} label="Smart quotes" onChange={(smart_quotes) => setDraft((current) => ({ ...current, smart_quotes }))} />
        </SettingField>
        <SettingField
          id="writing-spellcheck"
          label="Spellcheck language"
          help="Which dictionary the editor underlines with. Off leaves spellcheck out of the editor."
          changed={isChanged(saved, draft, "spellcheck_language")}
          onReset={() => reset("spellcheck_language")}
        >
          <Select
            ariaLabel="Spellcheck language"
            value={draft.spellcheck_language}
            onChange={(spellcheck_language) => setDraft((current) => ({ ...current, spellcheck_language: spellcheck_language as SpellcheckLanguage }))}
            options={SPELLCHECK_LANGUAGES}
          />
        </SettingField>
      </section>
      <ResetSection section="writing" name="Writing defaults" onDone={reload} />
    </SettingsFrame>
  );
}
