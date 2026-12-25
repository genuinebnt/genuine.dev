"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useId, useState } from "react";
import { Select } from "@/components/ui/Select";
import { failureReason } from "../../../lib/admin/client";
import { adminUpdateIdea, type Idea } from "../../../lib/contentTools";
import { fetchTopics, type Topic } from "../../../lib/topic";
import EditWithAi from "../editAi/EditWithAi";
import ErrorNote from "../../ui/ErrorNote";

/** The longest note an idea takes (`domain::IdeaDraft`). */
const NOTE_MAX = 500;
const TITLE_MAX = 120;
const NO_TOPIC = "";

/**
 * Edits one idea in place (board "Admin · Edit with AI · surfaces that had no screen", 5c-2): its title, topic,
 * target date and note, with "Edit with AI" for the two text fields. Saving writes the whole idea; Cancel leaves it.
 */
export default function IdeaEditor({ idea, onSaved, onCancel }: { idea: Idea; onSaved: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(idea.title);
  const [topic, setTopic] = useState(idea.topic ?? NO_TOPIC);
  const [date, setDate] = useState(idea.target_date ?? "");
  const [note, setNote] = useState(idea.note);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    void fetchTopics().then(setTopics);
  }, []);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminUpdateIdea(idea.id, { title: title.trim(), topic: topic || null, target_date: date.trim() || null, note: note.trim() });
      onSaved();
    } catch (e) {
      setError(failureReason(e, "That idea wasn't saved. Dates are YYYY-MM-DD."));
      setBusy(false);
    }
  };

  const options = [{ value: NO_TOPIC, label: "No topic" }, ...topics.map((entry) => ({ value: entry.key, label: entry.label }))];

  return (
    <div className="ea-idea" role="group" aria-label={`Edit the idea ${idea.title}`}>
      <EditWithAi
        kind="idea"
        values={{ title, note }}
        onChange={(changes) => {
          if (changes.title !== undefined) setTitle(changes.title);
          if (changes.note !== undefined) setNote(changes.note);
        }}
        context={topic ? `The idea's topic is ${topic}.` : undefined}
      />
      <div className="k-fld">
        <label htmlFor={`${id}-title`}>Title</label>
        <input {...fieldProps("text")} id={`${id}-title`} className="k-inp" maxLength={TITLE_MAX} value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="k-fld">
        <label htmlFor={`${id}-topic`}>Topic</label>
        <Select id={`${id}-topic`} value={topic} onChange={setTopic} options={options} />
      </div>
      <div className="k-fld">
        <label htmlFor={`${id}-date`}>Target date</label>
        <input {...fieldProps("code")} id={`${id}-date`} className="k-inp mono" placeholder="2026-11-20" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="k-fld">
        <label htmlFor={`${id}-note`}>Note</label>
        <textarea {...areaProps("text")} id={`${id}-note`} className="k-inp set-area" rows={3} maxLength={NOTE_MAX} value={note} placeholder="What the post would say, or where the idea came from" onChange={(event) => setNote(event.target.value)} />
        <span className="k-help">{note.length} of {NOTE_MAX}</span>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="ea-idea-acts">
        <button type="button" className="k-btn xs go" disabled={busy || !title.trim()} onClick={() => void save()}>
          Save
        </button>
        <button type="button" className="k-btn xs" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
