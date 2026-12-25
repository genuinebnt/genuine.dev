"use client";

import { useEffect, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import SettingField from "./SettingField";
import { KEY_LIMIT_FIELDS, adminKeyLimits, adminPutKeyLimits, type LimitsView } from "../../../lib/admin/aiUsage";
import { failureWords } from "../../../lib/failureWords";
import { limitText, readLimit } from "../../../lib/admin/runLimits";
import ErrorNote from "../../ui/ErrorNote";

const MODELS = ["chat", "embeddings"] as const;
type Field = (typeof KEY_LIMIT_FIELDS)[number];
type Model = (typeof MODELS)[number];
const fieldId = (model: Model, field: Field) => `key-limit-${model}-${field.name}`;

/**
 * What the key may use, for the meters in Analytics → AI. A blank field counts with what the provider's refusals named, or with its
 * published free limits; the owner types a number when their key has others. Saved when a field is left.
 */
export function KeyLimitsPanel() {
  const [view, setView] = useState<LimitsView | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string | null>>({});
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    adminKeyLimits().then(setView, (error: unknown) => setFailure(failureWords(error, "The key’s limits could not be loaded.")));
  }, []);

  async function leave(model: Model, field: Field) {
    const id = fieldId(model, field);
    if (!view || texts[id] === undefined) return;
    const read = readLimit(texts[id], field);
    setProblems((all) => ({ ...all, [id]: read.ok ? null : read.problem }));
    if (!read.ok) return;
    const { [id]: _typed, ...rest } = texts;
    if (read.value === view[model][field.name]) return setTexts(rest);
    const next = { ...view, [model]: { ...view[model], [field.name]: read.value } };
    setFailure(null);
    try {
      await adminPutKeyLimits({ chat: next.chat, embeddings: next.embeddings });
      setView(next);
      setTexts(rest);
    } catch (error) {
      setFailure(failureWords(error, "That limit could not be saved."));
    }
  }

  return (
    <section id="key-limits" className="ly-pn set-pn" aria-label="Limits of your key">
      <h5 className="ly-pnh">
        <span>Limits of your key</span>
      </h5>
      <p className="set-note">Analytics → AI measures against these. A blank one uses the number shown in it, when the provider has named one.</p>
      {view &&
        MODELS.map((model) => [
          <h6 key={model} className="set-sub-h">
            {view[`${model}_model`]}
          </h6>,
          ...KEY_LIMIT_FIELDS.map((field) => {
            const id = fieldId(model, field);
            return (
              <SettingField key={id} id={id} label={field.label} labelFor={`${id}-input`} error={problems[id]}>
                <input
                  {...fieldProps("number")}
                  id={`${id}-input`}
                  className={`k-inp mono num${problems[id] ? " err" : ""}`}
                  value={texts[id] ?? limitText(view[model][field.name])}
                  placeholder={limitText(view[`${model}_known`][field.name]) || "Not known"}
                  onChange={(event) => setTexts({ ...texts, [id]: event.target.value })}
                  onBlur={() => void leave(model, field)}
                  onKeyDown={(event) => event.key === "Enter" && void leave(model, field)}
                />
              </SettingField>
            );
          }),
        ])}
      {failure && (
        <ErrorNote>
          {failure}
        </ErrorNote>
      )}
    </section>
  );
}
