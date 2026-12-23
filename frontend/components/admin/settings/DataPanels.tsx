"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminAssistantData,
  adminDeleteConversations,
  adminPutKeeping,
  adminRestoreConversations,
  choiceOf,
  dayChoices,
  downloadAssistantData,
  GETS_WORDS,
  KEPT_WORDS,
  monthChoices,
  monthsOf,
  type AssistantData,
  type Keeping,
} from "../../../lib/admin/assistantData";
import { formatBytes } from "../../../lib/admin/media";
import { formatDay } from "../../../lib/dates";
import { failureWords } from "../../../lib/failureWords";
import { plural } from "../../../lib/plural";
import SettingField from "./SettingField";
import { Segmented } from "./controls";

const conversations = (n: number) => plural(n, "conversation");

/**
 * Settings, AI, Data (docs/redesign `AssistantScreens`): what the assistant keeps, for how long, who outside this server is sent
 * anything, a copy of all of it, and moving every conversation to Deleted.
 */
export function DataPanels() {
  const [data, setData] = useState<AssistantData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminAssistantData().then(
        (next) => {
          setData(next);
          setFailed(null);
        },
        (error) => setFailed(failureWords(error, "What the assistant keeps couldn’t be read. Reload to try again.")),
      ),
    [],
  );
  useEffect(() => void load(), [load]);

  if (!data) return failed ? <p className="set-note" role="alert">{failed}</p> : null;
  return (
    <>
      <KeptPanel data={data} />
      <KeepingPanel keeping={data.keeping} onChange={(keeping) => setData({ ...data, keeping })} />
      <ReceiversPanel data={data} />
      <TakePanel count={data.conversations_to_delete} onChanged={load} />
    </>
  );
}

function KeptPanel({ data }: { data: AssistantData }) {
  const total = data.kept.reduce((sum, row) => sum + row.bytes, 0);
  return (
    <section className="ly-pn set-pn" aria-label="What it keeps">
      <h5 className="ly-pnh">
        <span>What it keeps</span>
      </h5>
      <p className="set-note">{formatBytes(total)} in your site&rsquo;s database, which only you can open.</p>
      {data.kept.map(({ kind, rows, bytes, oldest }) => (
        <SettingField
          key={kind}
          id={`kept-${kind}`}
          label={KEPT_WORDS[kind].label}
          help={rows === 0 ? "None yet" : `${KEPT_WORDS[kind].help} · ${rows.toLocaleString()}${oldest ? `, the oldest from ${formatDay(oldest, { local: true })}` : ""}`}
        >
          <span className="set-val">{formatBytes(bytes)}</span>
        </SettingField>
      ))}
    </section>
  );
}

function KeepingPanel({ keeping, onChange }: { keeping: Keeping; onChange: (next: Keeping) => void }) {
  const [error, setError] = useState<string | null>(null);
  async function save(next: Keeping) {
    onChange(next);
    setError(null);
    try {
      await adminPutKeeping(next);
    } catch (refused) {
      onChange(keeping);
      setError(failureWords(refused, "Not saved. Try again in a moment."));
    }
  }
  return (
    <section className="ly-pn set-pn" aria-label="For how long">
      <h5 className="ly-pnh">
        <span>For how long</span>
      </h5>
      <p className="set-note">Pinned conversations always stay. One that is too old moves to Deleted and waits there 30 days.</p>
      <SettingField id="keep-conversations" label="Conversations" help="Counted from the last message">
        <Segmented
          label="How long conversations are kept"
          value={choiceOf(keeping.conversation_months)}
          options={monthChoices(keeping.conversation_months)}
          onChange={(value) => void save({ ...keeping, conversation_months: monthsOf(value) })}
          color="var(--vio)"
        />
      </SettingField>
      <SettingField id="keep-steps" label="Steps of each answer" help="The answer itself stays. Steps older than this are gone for good after the nightly clean-up." error={error}>
        <Segmented
          label="How long the steps of an answer are kept"
          value={String(keeping.run_detail_days)}
          options={dayChoices(keeping.run_detail_days)}
          onChange={(value) => void save({ ...keeping, run_detail_days: Number(value) })}
          color="var(--vio)"
        />
      </SettingField>
    </section>
  );
}

function ReceiversPanel({ data }: { data: AssistantData }) {
  return (
    <section className="ly-pn set-pn" aria-label="Who else sees it">
      <h5 className="ly-pnh">
        <span>Who else sees it</span>
      </h5>
      <p className="set-note">
        {data.receivers.length > 0 ? "Only what a question needs, when you ask it." : "Nobody: no outside service is set up."}
      </p>
      {data.receivers.map(({ name, gets }, index) => (
        <SettingField key={`${name} ${gets} ${index}`} id={`sent-${index}`} label={name} help={GETS_WORDS[gets].what}>
          <span className="set-val">{GETS_WORDS[gets].when}</span>
        </SettingField>
      ))}
    </section>
  );
}

function TakePanel({ count, onChanged }: { count: number; onChanged: () => Promise<void> }) {
  const [copy, setCopy] = useState<"none" | "making" | "done">("none");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState<{ conversations: number; deleted_at: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);

  // The pressed button leaves the page, so the focus goes to what took its place, once that can be pressed.
  const wasGone = useRef(false);
  useEffect(() => {
    if (busy || Boolean(gone) === wasGone.current) return;
    wasGone.current = Boolean(gone);
    (gone ? undoButton : deleteButton).current?.focus();
  }, [gone, busy]);

  async function download() {
    setCopy("making");
    setError(null);
    try {
      await downloadAssistantData();
      setCopy("done");
    } catch (refused) {
      setCopy("none");
      setError(failureWords(refused, "The copy couldn’t be made. Try again in a moment."));
    }
  }

  async function change(work: () => Promise<void>, otherwise: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await onChanged();
    } catch (refused) {
      setError(failureWords(refused, otherwise));
    } finally {
      setBusy(false);
    }
  }

  const remove = () =>
    change(async () => {
      setGone(await adminDeleteConversations());
      setAsking(false);
    }, "Nothing was deleted. Try again in a moment.");
  const undo = (deletedAt: string) =>
    change(async () => {
      await adminRestoreConversations(deletedAt);
      setGone(null);
    }, "They couldn’t be brought back. They are still under Deleted in the assistant.");
  const keep = () => {
    setAsking(false);
    deleteButton.current?.focus();
  };

  const copyWords = { none: "Download", making: "Preparing…", done: "Downloaded" }[copy];
  return (
    <section className="ly-pn set-pn" aria-label="Take it or delete it">
      <h5 className="ly-pnh">
        <span>Take it or delete it</span>
      </h5>
      <SettingField id="data-copy" label="A copy of everything" help="One zip: conversations, notes, files, history" error={error}>
        <button type="button" className="set-btn" disabled={copy === "making"} onClick={() => void download()}>
          {copyWords}
        </button>
      </SettingField>
      {gone ? (
        <div className="set-said" role="status">
          <span>{conversations(gone.conversations)} moved to Deleted for 30 days.</span>
          <button ref={undoButton} type="button" disabled={busy} onClick={() => void undo(gone.deleted_at)}>
            Undo
          </button>
        </div>
      ) : (
        <SettingField id="data-delete" label="Delete every conversation" help={count > 0 ? "Your posts and notes stay" : "There are none"}>
          <button ref={deleteButton} type="button" className="set-btn bad" disabled={count === 0} aria-expanded={asking} onClick={() => setAsking(true)}>
            Delete…
          </button>
        </SettingField>
      )}
      {asking && (
        <div className="set-ask" role="group" aria-label="Delete every conversation">
          <p>
            Move {count > 1 ? "all " : ""}
            {conversations(count)} to Deleted? You can bring {count > 1 ? "them" : "it"} back for 30 days.
          </p>
          <div className="set-actions">
            <button type="button" className="set-btn" disabled={copy === "making"} onClick={() => void download()}>
              {copy === "none" ? "Download a copy first" : copy === "making" ? "Preparing…" : "Copy downloaded"}
            </button>
            <button type="button" className="set-btn bad" disabled={busy} onClick={() => void remove()}>
              Delete {count.toLocaleString()}
            </button>
            <button type="button" className="set-btn" autoFocus onClick={keep}>
              Keep {count > 1 ? "them" : "it"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
