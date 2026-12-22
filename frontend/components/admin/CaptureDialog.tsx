"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../hooks/useLayer";
import { adminCreateIdea, adminTags, type TagUse } from "../../lib/contentTools";
import { failureReason } from "../../lib/admin/client";
import { noteWithTags, parseCapture, suggestTags, suggestTopic } from "../../lib/capture";
import { showToast } from "../../lib/toast";
import { fetchTopics, type Topic } from "../../lib/topic";
import { useFocusTrap } from "../ui/useFocusTrap";

/**
 * Quick capture (board A7, X7): ⌘⇧N or Alt⇧N anywhere in admin opens one field; ↵ files the text or link into the ideas lane.
 * Tags and a topic are suggested from words you already use and kept only if you leave them on. Text and links only; nothing
 * leaves the browser except the idea itself.
 */
export function CaptureDialog() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key.toLowerCase() === "n" && (event.metaKey || event.ctrlKey || event.altKey)) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-capture", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-capture", onOpen);
    };
  }, []);
  return open ? <Capture onClose={() => setOpen(false)} /> : null;
}

function Capture({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [tags, setTags] = useState<TagUse[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [dropped, setDropped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useFocusTrap(dialogRef);
  useLayer(true, onClose);

  useEffect(() => {
    field.current?.focus();
    adminTags().then((overview) => setTags(overview.tags)).catch(() => {});
    fetchTopics().then(setTopics).catch(() => {});
  }, []);

  const suggested = suggestTags(text, tags.map((entry) => ({ tag: entry.tag, count: entry.documents })));
  const kept = suggested.filter((tag) => !dropped.includes(tag));
  const topic = suggestTopic(text, topics);

  async function save() {
    const captured = parseCapture(text);
    if (!captured || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await adminCreateIdea({ title: captured.title, topic, target_date: null, note: noteWithTags(captured, kept) });
      showToast({ text: "Saved to your ideas", detail: captured.title });
      onClose();
    } catch (error) {
      setProblem(failureReason(error, "Couldn't save that. Your text is still here."));
      setBusy(false);
    }
  }

  return createPortal(
    <div ref={leaveMotion} className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className="ed-dialog narrow" role="dialog" aria-modal="true" aria-label="Capture" data-tile="capture">
        <div className="mh">
          <b>Capture</b>
        </div>
        <div className="mb">
          <textarea
            ref={field}
            className="k-inp"
            rows={3}
            aria-label="What do you want to keep?"
            placeholder="A thought or a link, to file under your ideas"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void save();
              } else if (event.key === "Escape") onClose();
            }}
            {...areaProps("text")}
          />
          {(suggested.length > 0 || topic) && (
            <div className="ab-chips" aria-label="Suggested tags">
              {suggested.map((tag) => (
                <button key={tag} type="button" className={`ab-chip${dropped.includes(tag) ? "" : " a"}`} aria-pressed={!dropped.includes(tag)} onClick={() => setDropped((now) => (now.includes(tag) ? now.filter((other) => other !== tag) : [...now, tag]))}>
                  {tag}
                </button>
              ))}
              {topic && <span className="ab-chip">in {topic}</span>}
              <span className="ab-m">suggested</span>
            </div>
          )}
          <span className="k-help" role={problem ? "alert" : undefined}>
            {problem ?? "One field, saved on ↵. Filing happens afterwards, not in your way. Text and links only."}
          </span>
        </div>
        <div className="mf">
          <button type="button" className="k-btn sm" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="k-btn sm go" onClick={() => void save()} disabled={busy || !text.trim()}>
            {busy ? "Saving…" : "Save to ideas ↵"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
