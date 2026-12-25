"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  adminAssistantData,
  adminDeleteConversations,
  adminDeleteRunSteps,
  adminPutKeeping,
  adminRestoreConversations,
  choiceOf,
  dayChoices,
  downloadAnswerSteps,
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
import Segmented from "../../ui/Segmented";
import ErrorNote from "../../ui/ErrorNote";

const NOT_DELETED = "Nothing was deleted. Try again in a moment.";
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

  if (!data) return failed ? <ErrorNote>{failed}</ErrorNote> : null;
  return (
    <>
      <KeptPanel data={data} />
      <KeepingPanel keeping={data.keeping} onChange={(keeping) => setData({ ...data, keeping })} />
      <ReceiversPanel data={data} />
      <TakePanel count={data.conversations_to_delete} runs={data.runs_with_details} onChanged={load} />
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

type CopyFile = { state: "none" | "making" | "done"; error: string | null; take: () => Promise<void> };

/** A copy the owner can take before something goes, and how far it is. */
function useCopyFile(download: () => Promise<void>): CopyFile {
  const [state, setState] = useState<CopyFile["state"]>("none");
  const [error, setError] = useState<string | null>(null);
  async function take() {
    setState("making");
    setError(null);
    try {
      await download();
      setState("done");
    } catch (refused) {
      setState("none");
      setError(failureWords(refused, "The copy couldn’t be made. Try again in a moment."));
    }
  }
  return { state, error, take };
}

function TakePanel({ count, runs, onChanged }: { count: number; runs: number; onChanged: () => Promise<void> }) {
  const all = useCopyFile(downloadAssistantData);
  const steps = useCopyFile(downloadAnswerSteps);
  const [asking, setAsking] = useState<"conversations" | "steps" | null>(null);
  const [stepsGone, setStepsGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState<{ conversations: number; deleted_at: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const stepsButton = useRef<HTMLButtonElement>(null);
  const stepsNote = useRef<HTMLDivElement>(null);

  // The pressed button leaves the page, so the focus goes to what took its place, once that can be pressed.
  const wasGone = useRef(false);
  useEffect(() => {
    if (busy || Boolean(gone) === wasGone.current) return;
    wasGone.current = Boolean(gone);
    (gone ? undoButton : deleteButton).current?.focus();
  }, [gone, busy]);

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
      setAsking(null);
    }, NOT_DELETED);
  const removeSteps = () =>
    change(async () => {
      await adminDeleteRunSteps();
      setAsking(null);
      setStepsGone(true);
    }, NOT_DELETED);
  const undo = (deletedAt: string) =>
    change(async () => {
      await adminRestoreConversations(deletedAt);
      setGone(null);
    }, "They couldn’t be brought back. They are still under Deleted in the assistant.");
  const keep = () => {
    (asking === "steps" ? stepsButton : deleteButton).current?.focus();
    setAsking(null);
  };
  useEffect(() => {
    if (stepsGone) stepsNote.current?.focus();
  }, [stepsGone]);

  const refusal = error ?? all.error ?? steps.error;
  return (
    <section className="ly-pn set-pn" aria-label="Take it or delete it">
      <h5 className="ly-pnh">
        <span>Take it or delete it</span>
      </h5>
      <SettingField id="data-copy" label="A copy of everything" help="One zip: conversations, notes, files, history" error={refusal}>
        <button type="button" className="set-btn" disabled={all.state === "making"} onClick={() => void all.take()}>
          {{ none: "Download", making: "Preparing…", done: "Downloaded" }[all.state]}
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
          <button ref={deleteButton} type="button" className="set-btn bad" disabled={count === 0} aria-expanded={asking === "conversations"} onClick={() => setAsking("conversations")}>
            Delete…
          </button>
        </SettingField>
      )}
      {asking === "conversations" && (
        <BeforeDeleting label="Delete every conversation" copy={all} busy={busy} deletes={`Delete ${count.toLocaleString()}`} keeps={`Keep ${count > 1 ? "them" : "it"}`} onDelete={remove} onKeep={keep}>
          Move {count > 1 ? "all " : ""}
          {conversations(count)} to Deleted? You can bring {count > 1 ? "them" : "it"} back for 30 days.
        </BeforeDeleting>
      )}
      {stepsGone ? (
        <div ref={stepsNote} className="set-said" role="status" tabIndex={-1}>
          <span>The steps are deleted. Your answers are all still there.</span>
        </div>
      ) : (
        <SettingField id="data-delete-steps" label="Delete the steps of every answer" help={runs > 0 ? "The answers, and Undo, stay" : "There are none"}>
          <button ref={stepsButton} type="button" className="set-btn bad" disabled={runs === 0} aria-expanded={asking === "steps"} onClick={() => setAsking("steps")}>
            Delete…
          </button>
        </SettingField>
      )}
      {asking === "steps" && (
        <BeforeDeleting label="Delete the steps of every answer" copy={steps} busy={busy} deletes="Delete the steps" keeps="Keep them" onDelete={removeSteps} onKeep={keep}>
          Delete what it read and tried for {plural(runs, "answer")}? The steps can&rsquo;t be brought back, and you can no longer see what those answers were based on.
        </BeforeDeleting>
      )}
    </section>
  );
}

/** The question before something large goes: what happens, a copy first, and the way out. */
function BeforeDeleting({
  label,
  copy,
  busy,
  deletes,
  keeps,
  onDelete,
  onKeep,
  children,
}: {
  label: string;
  copy: CopyFile;
  busy: boolean;
  deletes: string;
  keeps: string;
  onDelete: () => Promise<void>;
  onKeep: () => void;
  children: ReactNode;
}) {
  return (
    <div className="set-ask" role="group" aria-label={label}>
      <p>{children}</p>
      <div className="set-actions">
        <button type="button" className="set-btn" disabled={copy.state === "making"} onClick={() => void copy.take()}>
          {{ none: "Download a copy first", making: "Preparing…", done: "Copy downloaded" }[copy.state]}
        </button>
        <button type="button" className="set-btn bad" disabled={busy} onClick={() => void onDelete()}>
          {deletes}
        </button>
        <button type="button" className="set-btn" autoFocus onClick={onKeep}>
          {keeps}
        </button>
      </div>
    </div>
  );
}
