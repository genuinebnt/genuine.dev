"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { adminCreateSeriesFromTemplate, adminSeriesTemplates, type SeriesTemplate } from "../../../lib/contentTools";
import ErrorNote from "../../ui/ErrorNote";

/**
 * "New series from template" (docs/redesign `ContentTools`): pick an outline, name the series, and
 * get the series with one labelled, ordered draft per part. Nothing is published.
 */
export default function SeriesTemplateForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const [templates, setTemplates] = useState<SeriesTemplate[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminSeriesTemplates().then(
      (found) => {
        setTemplates(found);
        setPicked((current) => current ?? found[0]?.key ?? null);
      },
      () => setError("Couldn't load the templates."),
    );
  }, []);

  const template = templates.find((candidate) => candidate.key === picked);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!template || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await adminCreateSeriesFromTemplate(template.key, name);
      onCreated();
    } catch (err) {
      setError(failureReason(err, "The series wasn't created."));
      setSaving(false);
    }
  }

  return (
    <form className="lb-sform" onSubmit={create} aria-label="New series from template">
      <div className="ct-tpls" role="radiogroup" aria-label="Template">
        {templates.map((candidate) => (
          <button
            key={candidate.key}
            type="button"
            role="radio"
            aria-checked={candidate.key === picked}
            className={`ct-tpl${candidate.key === picked ? " on" : ""}`}
            onClick={() => setPicked(candidate.key)}
          >
            <b>{candidate.name}</b>
            <p>{candidate.description}</p>
            <span className="ct-chips">
              {candidate.parts.map((part, index) => (
                <span key={part.label} className="k-chip sm">
                  {index + 1} {part.label}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="k-fld">
        <label htmlFor="tpl-name">Series name</label>
        <input {...fieldProps("text")} id="tpl-name" className="k-inp" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required />
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="lb-sform-foot">
        <button type="submit" className="k-btn go xs" disabled={saving || !template || !name.trim()}>
          {template ? `Create series and ${template.parts.length} drafts` : "Create series"}
        </button>
        <button type="button" className="k-btn xs" onClick={onCancel}>
          Cancel
        </button>
        <span className="k-help">Nothing is published.</span>
      </div>
    </form>
  );
}
