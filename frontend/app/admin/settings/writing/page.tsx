"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { Select } from "../../../../components/ui/Select";
import { KeyWords } from "../../../../components/KeyHint";
import { fetchTopics, type Topic } from "../../../../lib/topic";
import { DEFAULT_WRITING_DEFAULTS, fetchWritingDefaults, saveWritingDefaults, TEMPLATE_LIMIT, SPELLCHECK_LANGUAGES, type Autosave, type SpellcheckLanguage } from "../../../../lib/writingDefaults";

const NO_TOPIC = "";
const AUTOSAVE: { value: Autosave; label: string }[] = [
  { value: "2.5", label: "2.5 s" },
  { value: "5", label: "5 s" },
  { value: "10", label: "10 s" },
];

/** Settings → Writing defaults (docs/redesign board 27, M213). */
export default function WritingSettingsPage() {
  const { draft, setDraft, set, field, reload } = useSettingsForm({ initial: DEFAULT_WRITING_DEFAULTS, load: fetchWritingDefaults, save: saveWritingDefaults });
  const [topics, setTopics] = useState<Topic[]>([]);

  useEffect(() => void fetchTopics().then(setTopics), []);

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
          {...field("default_topic")}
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
          {...field("new_post_template")}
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
          help={<KeyWords>How long after your last keystroke a draft that already exists saves itself. A new post waits for its first ⌘S; live and scheduled posts wait for Update.</KeyWords>}
          {...field("autosave")}
        >
          <Segmented value={draft.autosave} options={AUTOSAVE} label="Drafts save after" onChange={(autosave) => set("autosave", autosave)} />
        </SettingField>
        <SettingField
          id="writing-smart-quotes"
          label="Smart quotes"
          help="Straight quotes become curly as you type. Code blocks keep straight ones."
          {...field("smart_quotes")}
        >
          <Switch on={draft.smart_quotes} label="Smart quotes" onChange={(smart_quotes) => set("smart_quotes", smart_quotes)} />
        </SettingField>
        <SettingField
          id="writing-spellcheck"
          label="Spellcheck language"
          help="Which dictionary the editor underlines with. Off leaves spellcheck out of the editor."
          {...field("spellcheck_language")}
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
