"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Select } from "@/components/ui/Select";
import { Typeahead } from "@/components/ui/Typeahead";
import { addToSeries, adminEditMany, joining, joinsAs, showChanged, tagCounts, tagsSummary, touches, type BulkChange } from "@/lib/admin/editMany";
import { failureReason } from "@/lib/admin/client";
import type { AdminItem } from "@/lib/admin/types";
import type { SeriesRecord } from "@/lib/series";
import { isWithin } from "@/lib/outsidePress";
import { useDismiss } from "@/hooks/useDismiss";
import { fetchTopics, topicColor, type Topic } from "@/lib/topic";
import { showToast, showUndoToast } from "@/lib/toast";
import { plural } from "../../../lib/plural";
import CloseIcon from "../../ui/CloseIcon";

type Field = "topic" | "tags" | "series" | "email";
const FIELDS: { id: Field; label: string }[] = [
  { id: "topic", label: "Topic" },
  { id: "tags", label: "Tags" },
  { id: "series", label: "Series" },
  { id: "email", label: "Email" },
];

/** The button on the selection bar whose popup is open: it closes the popup with its own press. */
export const OPEN_BULK_FIELD = "[data-bulk-field][aria-expanded=true]";

const documents = (n: number) => plural(n, "document");

/**
 * Topic, Tags, Series and Email on the Library's selection bar (docs/redesign `AdminTools`, section 6): one change to every
 * selected document, with Undo. `items` are the selected ones, `known` every tag in use.
 */
export default function BulkEdit({ items, series, known, onDone }: { items: AdminItem[]; series: SeriesRecord[]; known: string[]; onDone: () => void }) {
  const [open, setOpen] = useState<Field | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (act: () => Promise<void>) => {
    setBusy(true);
    try {
      await act();
      setOpen(null);
    } catch (error) {
      showToast({ tone: "error", text: "That change wasn't saved", detail: failureReason(error, "Try again.") });
    } finally {
      setBusy(false);
      onDone();
    }
  };

  const change = (what: BulkChange, done: (count: string) => string) =>
    run(async () => {
      const { changed } = await adminEditMany(items.map((item) => item.slug), what);
      showChanged(done(documents(changed.length)), changed, onDone);
    });

  const join = (target: SeriesRecord, posts: AdminItem[]) =>
    run(async () => {
      const undo = await addToSeries(target.slug, posts.map((post) => post.slug));
      showUndoToast(`${documents(posts.length)} added to “${target.name}”`, async () => {
        await undo();
        onDone();
      });
    });

  const popup = useRef<HTMLDivElement>(null);
  useDismiss(open !== null, (target) => isWithin(popup.current, target) || target.closest(OPEN_BULK_FIELD) !== null, () => setOpen(null));

  return (
    <>
      {FIELDS.map(({ id, label }) => (
        <button key={id} className="k-btn xs" type="button" data-bulk-field="" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
          {label}
        </button>
      ))}
      {open && (
        <div
          ref={popup}
          className="lb-menu ad-pop"
          role="group"
          aria-label={open === "email" ? "Email when published" : FIELDS.find((field) => field.id === open)?.label}
        >
          {open === "topic" && <TopicEdit items={items} busy={busy} onSave={(topic, name) => void change({ topic }, (count) => `${count} moved to ${name}`)} />}
          {open === "tags" && <TagsEdit items={items} known={known} busy={busy} onSave={(add, remove) => void change({ tags: { add, remove } }, (count) => `Tags changed on ${count}`)} />}
          {open === "series" && <SeriesEdit items={items} series={series} busy={busy} onSave={(target, posts) => void join(target, posts)} />}
          {open === "email" && <EmailEdit items={items} busy={busy} onSave={(email) => void change({ email }, (count) => `${count} ${email ? "will be emailed" : "will go out without an email"}`)} />}
        </div>
      )}
    </>
  );
}

function Foot({ says, action, disabled, onSave }: { says: string; action: string; disabled: boolean; onSave: () => void }) {
  return (
    <div className="ad-sum">
      <span>{says}</span>
      <button className="k-btn xs go" type="button" disabled={disabled} onClick={onSave}>
        {action}
      </button>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <div className="k-lab">{children}</div>;
}

function TopicEdit({ items, busy, onSave }: { items: AdminItem[]; busy: boolean; onSave: (topic: string, name: string) => void }) {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [picked, setPicked] = useState<Topic | null>(null);
  useEffect(() => {
    void fetchTopics().then(setTopics);
  }, []);
  const count = picked ? touches(items, { topic: picked.key }) : 0;
  return (
    <>
      <Title>Topic</Title>
      <div className="k-chips">
        {topics.map((topic) => (
          <button key={topic.key} type="button" className={`k-chip sm${picked?.key === topic.key ? " on" : ""}`} style={{ "--c": topicColor(topic.key) } as CSSProperties} aria-pressed={picked?.key === topic.key} onClick={() => setPicked(topic)}>
            {topic.label}
          </button>
        ))}
      </div>
      <Foot says={picked ? `Changes ${count} of ${items.length}` : "Pick a topic"} action="Set topic" disabled={busy || count === 0} onSave={() => picked && onSave(picked.key, picked.label)} />
    </>
  );
}

function TagsEdit({ items, known, busy, onSave }: { items: AdminItem[]; known: string[]; busy: boolean; onSave: (add: string[], remove: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const [adding, setAdding] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string[]>([]);
  const add = (raw: string) => {
    const tag = raw.trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, "-");
    if (tag) {
      setAdding((all) => (all.includes(tag) ? all : [...all, tag]));
      setRemoving((all) => all.filter((one) => one !== tag));
    }
    setTyped("");
  };
  const counts = tagCounts(items);
  return (
    <>
      <Title>Tags</Title>
      <Typeahead className="k-inp" value={typed} onChange={setTyped} onSubmit={add} items={known.filter((tag) => !adding.includes(tag)).map((tag) => ({ value: tag }))} placeholder="Add a tag…" aria-label="Add a tag" />
      <div className="k-chips">
        {adding.map((tag) => (
          <button key={`+${tag}`} type="button" className="k-chip sm on" style={{ "--c": "var(--grn)" } as CSSProperties} aria-label={`Do not add ${tag}`} onClick={() => setAdding((all) => all.filter((one) => one !== tag))}>
            + {tag}
          </button>
        ))}
        {counts
          .filter(({ tag }) => !adding.includes(tag))
          .map(({ tag, on }) => {
            const goes = removing.includes(tag);
            return (
              <button key={tag} type="button" className={`k-chip sm${goes ? " on" : ""}`} style={{ "--c": "var(--bad)" } as CSSProperties} aria-pressed={goes} aria-label={`Remove ${tag} from ${on}`} onClick={() => setRemoving((all) => (goes ? all.filter((one) => one !== tag) : [...all, tag]))}>
                {goes ? `− ${tag}` : `${tag} · ${on} of ${items.length}`} {!goes && <CloseIcon size={11} />}
              </button>
            );
          })}
      </div>
      <Foot says={tagsSummary(items, adding, removing)} action="Save tags" disabled={busy || touches(items, { tags: { add: adding, remove: removing } }) === 0} onSave={() => onSave(adding, removing)} />
    </>
  );
}

function SeriesEdit({ items, series, busy, onSave }: { items: AdminItem[]; series: SeriesRecord[]; busy: boolean; onSave: (target: SeriesRecord, posts: AdminItem[]) => void }) {
  const [picked, setPicked] = useState("");
  const target = series.find((one) => one.slug === picked);
  const posts = target ? joining(items, target) : [];
  const leaving = posts.filter((post) => post.series).length;
  const others = items.length - items.filter((item) => item.kind === "post").length;
  return (
    <>
      <Title>Series</Title>
      <div className="k-fld">
        <Select value={picked} options={series.map((one) => ({ value: one.slug, label: one.name }))} onChange={setPicked} ariaLabel="Series" placeholder={series.length > 0 ? "Pick a series…" : "No series yet"} disabled={series.length === 0} />
      </div>
      <span className="k-help">{target ? joinsAs(target, posts.length) : others > 0 ? "Only posts can be parts of a series; the others stay out." : "Added at its end, in the order they were published."}</span>
      <Foot says={leaving > 0 ? `${plural(leaving, "leaves", "leave")} another series` : ""} action={posts.length > 0 ? `Add ${posts.length}` : "Add"} disabled={busy || posts.length === 0} onSave={() => target && onSave(target, posts)} />
    </>
  );
}

function EmailEdit({ items, busy, onSave }: { items: AdminItem[]; busy: boolean; onSave: (send: boolean) => void }) {
  const [send, setSend] = useState(false);
  const count = touches(items, { email: send });
  return (
    <>
      <Title>Email when published</Title>
      <div className="k-seg wide" role="radiogroup" aria-label="Email when published">
        {[true, false].map((value) => (
          <button key={String(value)} type="button" role="radio" aria-checked={send === value} className={send === value ? "on" : ""} onClick={() => setSend(value)}>
            {value ? "Send" : "Do not send"}
          </button>
        ))}
      </div>
      <span className="k-help">Only matters for posts that are not out yet.</span>
      <Foot says={`Changes ${count} of ${items.length}`} action="Save" disabled={busy || count === 0} onSave={() => onSave(send)} />
    </>
  );
}
