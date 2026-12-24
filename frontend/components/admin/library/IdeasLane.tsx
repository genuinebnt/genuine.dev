"use client";

import { usePageList } from "@/lib/actions/lists";
import { fieldProps } from "@/lib/fieldKinds";
import ItemAssist from "../assistant/ItemAssist";
import BulkEditWithAi, { BulkBar } from "../editAi/BulkEditWithAi";
import { Checkbox } from "@/components/ui/Checkbox";
import IdeaEditor from "./IdeaEditor";
import GhostCard from "../../ai/GhostCard";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { failureReason } from "../../../lib/admin/client";
import {
  adminCreateIdea,
  adminDeleteIdea,
  adminStartDraftFromIdea,
  adminUpdateIdea,
  behindRhythm,
  cadenceLabel,
  type IdeasLane as IdeasLaneData,
} from "../../../lib/contentTools";
import { topicColor } from "../../../lib/topic";
import { ideaSource } from "../../../lib/admin/suggestions";
import { useSuggestions } from "../../../lib/admin/useSuggestions";
import { formatDay } from "../../../lib/dates";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { usePageContext } from "../../../hooks/usePageContext";
import { ideasContext } from "../../../lib/agent/pageWords";
import CloseIcon from "../../ui/CloseIcon";

/** "20 Nov" from a `YYYY-MM-DD` read as written, so no timezone moves it a day. */
function dateLabel(isoDate: string): string {
  return formatDay(isoDate);
}

/**
 * The Calendar's ideas lane (docs/redesign `ContentTools`): idea cards waiting for a date, the
 * publishing rhythm they are judged against, and "Start draft". Drag a card onto a day to give it
 * a target date; the lane never schedules anything, since an idea has no body to publish.
 */
export default function IdeasLane({
  lane,
  onDragIdea,
  onDragEnd,
  onChanged,
  onError,
}: {
  lane: IdeasLaneData;
  onDragIdea: (id: string) => void;
  onDragEnd: () => void;
  onChanged: () => void;
  onError: (message: string | null) => void;
}) {
  const changed = useChangedMark();
  const router = useRouter();
  const confirm = useConfirm();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const { suggestions, refresh: refreshSuggestions } = useSuggestions();
  const ghost = suggestions.ideas[0];
  usePageContext(ideasContext(lane.ideas, picked, editing));

  async function saveAccepted(saves: { id: string; changes: Record<string, string> }[]) {
    for (const { id, changes } of saves) {
      const idea = lane.ideas.find((candidate) => candidate.id === id);
      if (idea) await adminUpdateIdea(id, { title: changes.title ?? idea.title, topic: idea.topic, target_date: idea.target_date, note: changes.note ?? idea.note });
    }
    onChanged();
  }

  async function attempt(work: () => Promise<void>, failure: string) {
    setBusy(true);
    try {
      await work();
      onError(null);
    } catch (e) {
      onError(failureReason(e, failure));
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    attempt(async () => {
      await adminCreateIdea({ title, topic: null, target_date: date.trim() || null, note: "" });
      setTitle("");
      setDate("");
      onChanged();
    }, "That idea wasn't saved. Dates are YYYY-MM-DD.");

  const takeSuggestion = () =>
    attempt(async () => {
      if (!ghost) return;
      await adminCreateIdea({ title: ghost.title, topic: ghost.topic, target_date: null, note: ghost.note });
      onChanged();
      refreshSuggestions();
    }, "That idea wasn't saved.");

  const startDraft = (id: string) =>
    attempt(async () => {
      const { slug } = await adminStartDraftFromIdea(id);
      router.push(`/admin/edit/${encodeURIComponent(slug)}`);
    }, "Couldn't start a draft from that idea.");

  async function remove(id: string, name: string) {
    const ok = await confirm({ title: `Delete the idea "${name}"?`, body: "It leaves the lane for good.", confirmLabel: "Delete", danger: true });
    if (ok) await attempt(async () => { await adminDeleteIdea(id); onChanged(); }, "Couldn't delete that idea.");
  }

  usePageList({
    id: "ideas",
    label: "ideas",
    filters: [],
    rows: lane.ideas.map((idea) => ({ id: idea.id, title: idea.title })),
    total: lane.ideas.length,
    ticks: { ticked: picked, set: setPicked },
  });

  return (
    <div className="c-card ct-ideas">
      <div className="k-lab">Ideas</div>
      <span className={`k-pill c ${behindRhythm(lane.cadence) ? "k-st-draft" : "k-st-pub"}`}>{cadenceLabel(lane.cadence)}</span>
      {lane.ideas.length === 0 && <p className="k-help">No ideas waiting. Jot one below.</p>}
      {picked.length > 0 && (
        <BulkBar count={picked.length}>
          <button type="button" className="k-chip sm" style={{ "--c": "var(--vio)" } as CSSProperties} aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
            ✦ Edit with AI
          </button>
        </BulkBar>
      )}
      {aiOpen && picked.length > 0 && (
        <BulkEditWithAi
          kind="idea"
          items={lane.ideas.filter((idea) => picked.includes(idea.id)).map((idea) => ({ id: idea.id, label: idea.title, values: { title: idea.title, note: idea.note } }))}
          onSave={saveAccepted}
          onClose={() => setAiOpen(false)}
        />
      )}
      {lane.ideas.map((idea) =>
        editing === idea.id ? (
          <div key={idea.id} className="ct-idea ct-idea-edit">
            <IdeaEditor idea={idea} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />
          </div>
        ) : (
        <div
          key={idea.id}
          {...changed(idea.id)}
          className="ct-idea ag-host"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", idea.id);
            onDragIdea(idea.id);
          }}
          onDragEnd={onDragEnd}
        >
          <b>{idea.title}</b>
          <button type="button" className="k-btn xs" disabled={busy} onClick={() => void startDraft(idea.id)}>
            Start draft
          </button>
          <div className="m">
            <Checkbox checked={picked.includes(idea.id)} onChange={(on) => setPicked((all) => (on ? [...all, idea.id] : all.filter((id) => id !== idea.id)))}>
              <span className="k-spoken">Select the idea {idea.title}</span>
            </Checkbox>
            {idea.topic && (
              <span className="tp" style={{ "--c": topicColor(idea.topic) } as CSSProperties}>
                {idea.topic}
              </span>
            )}
            <span>{idea.target_date ? `target ${dateLabel(idea.target_date)}` : "no date"}</span>
            <button type="button" className="k-btn xs" aria-label={`Edit the idea ${idea.title}`} onClick={() => setEditing(idea.id)}>
              Edit
            </button>
            <button type="button" className="x" aria-label={`Delete the idea ${idea.title}`} onClick={() => void remove(idea.id, idea.title)}>
              <CloseIcon size={14} />
            </button>
          </div>
          <ItemAssist item={{ kind: "idea", id: idea.id }} title={idea.title} />
        </div>
        ),
      )}
      {ghost && <GhostCard title={ghost.title} source={ideaSource(ghost)} busy={busy} onTake={() => void takeSuggestion()} />}
      <div className="ct-pair">
        <div className="k-fld">
          <label htmlFor="idea-title">New idea</label>
          <input {...fieldProps("text")} id="idea-title" className="k-inp" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="k-fld">
          <label htmlFor="idea-date">Target date</label>
          <input {...fieldProps("code")} id="idea-date" className="k-inp mono" placeholder="2026-11-20" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <button type="button" className="k-btn xs" disabled={busy || !title.trim()} onClick={() => void add()}>
        + idea
      </button>
      <p className="k-help"><span className="c-drag-tip">Drag a card onto a day to give it a target date. </span>Start draft makes an empty draft; schedule it once it is written.</p>
    </div>
  );
}
