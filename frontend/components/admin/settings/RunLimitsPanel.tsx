"use client";

import { useEffect, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import SettingField from "./SettingField";
import { LIMIT_FIELDS, adminPutRunLimits, adminRunLimits, limitText, readLimit, type LimitName, type RunLimits } from "../../../lib/admin/runLimits";
import ErrorNote from "../../ui/ErrorNote";

/**
 * How much one run of the owner's agents may use (board "Settings · AI · Assistant", "Limits per run"). A number replaces each
 * agent's own; blank leaves it. A change is saved when the field is left, if it reads as a limit, and applies from the next run.
 */
export function RunLimitsPanel() {
  const [saved, setSaved] = useState<RunLimits | null>(null);
  const [texts, setTexts] = useState<Record<LimitName, string> | null>(null);
  const [problems, setProblems] = useState<Partial<Record<LimitName, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    adminRunLimits()
      .then((limits) => {
        setSaved(limits);
        setTexts({ steps: limitText(limits.steps), seconds: limitText(limits.seconds), tokens: limitText(limits.tokens), cents: limitText(limits.cents) });
      })
      .catch(() => setFailure("The limits couldn't be loaded."));
  }, []);

  async function leave(field: (typeof LIMIT_FIELDS)[number]) {
    if (!saved || !texts) return;
    const read = readLimit(texts[field.name], field);
    if (!read.ok) {
      setProblems((all) => ({ ...all, [field.name]: read.problem }));
      return;
    }
    setProblems((all) => ({ ...all, [field.name]: undefined }));
    if (read.value === saved[field.name]) {
      setTexts({ ...texts, [field.name]: limitText(read.value) });
      return;
    }
    setFailure(null);
    try {
      const next = await adminPutRunLimits({ ...saved, [field.name]: read.value });
      setSaved(next);
      setTexts({ ...texts, [field.name]: limitText(next[field.name]) });
    } catch {
      setFailure("That limit couldn't be saved.");
    }
  }

  if (!texts) {
    return failure ? (
      <ErrorNote>
        {failure}
      </ErrorNote>
    ) : null;
  }

  return (
    <section className="ly-pn set-pn" aria-label="Limits per run">
      <h5 className="ly-pnh">
        <span>Limits per run</span>
      </h5>
      {LIMIT_FIELDS.map((field) => (
        <SettingField
          key={field.name}
          id={`run-limit-${field.name}`}
          label={field.label}
          labelFor={`run-limit-${field.name}-input`}
          error={problems[field.name]}
          help={`${field.help} Blank keeps each agent's own.`}
        >
          <input
            {...fieldProps("number")}
            id={`run-limit-${field.name}-input`}
            className="k-inp mono"
            value={texts[field.name]}
            placeholder="Agent's own"
            onChange={(event) => setTexts({ ...texts, [field.name]: event.target.value })}
            onBlur={() => void leave(field)}
          />
        </SettingField>
      ))}
      <p className="set-note">When a limit is reached the run stops and says which. The monthly cap still stops a run whatever is set here.</p>
      {failure && (
        <ErrorNote>
          {failure}
        </ErrorNote>
      )}
    </section>
  );
}
