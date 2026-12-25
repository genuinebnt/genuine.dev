"use client";

import Composer, { type ComposerHandle } from "../admin/assistant/Composer";
import ContextChips from "../admin/assistant/ContextChips";
import Transcript from "../admin/assistant/Transcript";
import { useGoToAnswer } from "../admin/assistant/useGoToAnswer";
import WayBack from "../admin/assistant/WayBack";
import { Working } from "../admin/assistant/Progress";
import { useEditorState } from "@tiptap/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { runAction } from "../../lib/actions/registry";
import type { ReviewReader } from "../../lib/admin/client";
import { pageBackground } from "../../lib/agent/background";
import type { Command } from "../../lib/agent/composer";
import { contextOpen, restoreContext } from "../../lib/agent/context";
import { DRAFT_CHIP } from "../../lib/agent/editorContext";
import type { Reply } from "../../lib/agent/reply";
import { caretKind, sectionAround } from "../../lib/editor/composeTargets";
import { readinessOf } from "../../lib/editor/readiness";
import { rememberStage, stageFor, STAGES, type Stage, type StageTool } from "../../lib/editor/stages";
import { COSTS, toolHint } from "../../lib/editor/toolCommands";
import { OUTLINE_PROMPT, toolById, toolsFor } from "../../lib/editor/tools";
import { plural } from "../../lib/plural";
import { PresenceSettingsSwitches } from "./agent/PresenceSettingsSwitches";
import { AiResults } from "./AiResults";
import { AiStages, toolsOf } from "./AiStages";
import { continueWriting } from "./aiTasks";
import { PendingProposals } from "./PendingProposals";
import { READERS } from "./ReviewCard";
import { openPhotoDrawing, runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";

const stay = () => undefined;

/** "2 to fix, 1 to look at, 3 notes": what waits in Checks, on the row that opens it. */
function checksHint(checks: EditorSession["checks"]): string {
  const { blockers, advice, notes } = readinessOf(checks);
  const waiting = [blockers && `${blockers} to fix`, advice && `${advice} to look at`, notes && plural(notes, "note")].filter(Boolean);
  return waiting.join(", ") || "nothing left to fix";
}

/**
 * The AI tab (EditorRoom.dc.html section 2): the assistant's one thread seen from the draft. What it is given shows as chips,
 * the tools for the whole post are listed by what the author is doing, their answers stay open together, and the composer is
 * the assistant's own, whose `/` menu finds every tool whatever the stage.
 */
export function AiTab({ session, phone = false }: { session: EditorSession; phone?: boolean }) {
  const { editor, assistant, sendChat, aiModel, continuity, aiResults, openResult, fields } = session;
  const { turns, busy: chatBusy, stop, resume, keepWaiting, decide, newChat, openThread, thread, armSmallModel } = assistant;
  const [stage, setStage] = useState<Stage>(() => stageFor(session.initial.slug));
  const [all, setAll] = useState(false);
  const [readAs, setReadAs] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLSpanElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const tab = useRef<HTMLDivElement>(null);
  // Nothing follows the end here by itself: only a new message or answer brings it into view.
  useGoToAnswer(tab, "editor", stay);

  // A new message, a change to answer, a finished answer and its Undo are brought into view above the composer.
  const toEnd = useCallback(() => end.current?.scrollIntoView({ block: "nearest" }), []);
  const latest = turns.at(-1);
  const latestStatus = latest?.role === "bot" ? latest.view.status : null;
  const asked = latest?.role === "bot" ? latest.view.pending.length : 0;
  useEffect(() => {
    if (turns.length > 0) toEnd();
  }, [turns.length, latestStatus, asked, toEnd]);
  const newest = aiResults[0]?.run;
  useEffect(() => {
    if (newest !== undefined) top.current?.scrollIntoView({ block: "nearest" });
  }, [newest]);

  const heading = useEditorState({ editor, selector: ({ editor: e }) => (e ? sectionAround(e.state.doc, e.state.selection.from).heading : "") }) ?? "";

  const choose = (next: Stage) => {
    setStage(next);
    setAll(false);
    setReadAs(false);
    rememberStage(fields.slug, next);
  };

  /** What each row that is not a registry tool does. */
  const own: Record<string, () => void> = {
    outline: () => void sendChat(OUTLINE_PROMPT.prompt, OUTLINE_PROMPT.label),
    "continue-writing": () => {
      setBusy(true);
      continueWriting(session)
        .catch(session.aiFailed)
        .finally(() => setBusy(false));
    },
    pictures: () => openResult({ kind: "images" }),
    "photo-drawing": () => openPhotoDrawing(session),
    review: () => openResult({ kind: "review" }),
    "tighten-section": () => {
      if (!editor) return;
      const { heading: title, ...section } = sectionAround(editor.state.doc, editor.state.selection.from);
      openResult({ kind: "tighten", section, heading: title });
    },
    cut: () => openResult({ kind: "cut" }),
    claims: () => openResult({ kind: "claims" }),
    contradictions: () => openResult({ kind: "contradictions" }),
    "series-continuity": () => openResult({ kind: "series" }),
    "reader-questions": () => openResult({ kind: "questions" }),
    "open-checks": () => void runAction("editor.openPanel", { panel: "checks" }),
    links: () => openResult({ kind: "links" }),
    metadata: () => openResult({ kind: "metadata" }),
  };

  /** A tool is about the draft, so running one puts the draft back into what the assistant is given. */
  const about = (go: () => void) => {
    restoreContext(DRAFT_CHIP);
    go();
  };
  const run = (tool: StageTool) => {
    const registered = toolById(tool.id);
    about(own[tool.id] ?? (() => registered && runTool(session, registered)));
  };
  const read = (reader: ReviewReader) => {
    setReadAs(false);
    about(() => openResult({ kind: "reader", reader }));
  };
  const blocked = (tool: StageTool) => busy || (!aiModel && !tool.modelFree);

  /** The rows as this post and this caret make them. */
  const rows = (of: Stage): StageTool[] =>
    toolsOf(of, continuity !== null).map((tool) => {
      if (tool.id === "open-checks") return { ...tool, hint: checksHint(session.checks) };
      if (tool.id === "tighten-section" && heading) return { ...tool, hint: heading };
      return tool;
    });

  // Read when the menu opens, so the tools offered suit the block the cursor is in then.
  const commandsNow = useRef<() => Command[]>(() => []);
  useLayoutEffect(() => {
    commandsNow.current = () => {
      const staged = STAGES.flatMap(({ id }) => rows(id))
        .filter((tool) => !blocked(tool))
        .flatMap((tool): Command[] =>
          tool.id === "read-as"
            ? (Object.keys(READERS) as ReviewReader[]).map((reader) => ({ name: `reader-${reader}`, hint: `the draft read as ${READERS[reader].label}, ${COSTS.model}`, does: "call", run: () => read(reader) }))
            : [{ name: tool.id, hint: `${COSTS[tool.cost]} · ${tool.label}: ${tool.hint}`, does: "call", run: () => run(tool) }],
        );
      if (!editor || !aiModel || busy) return staged;
      const { from, empty } = editor.state.selection;
      const here = toolsFor(caretKind(editor.state.doc, from), !empty).filter((tool) => tool.places !== "document");
      return [...staged, ...here.map((tool): Command => ({ name: tool.id, hint: toolHint(tool), does: "call", run: () => runTool(session, tool) }))];
    };
  });
  const commands = useCallback(() => commandsNow.current(), []);
  /** Sends a question again through the box, which reads the posts it names with `@`. */
  const again = (prompt: string, reply?: Reply | null) => composer.current?.submit(prompt, undefined, reply);

  return (
    <div className="ed-ai" ref={tab}>
      <PendingProposals session={session} />
      <div className="ed-ai-ctx">
        <span className="cap">What it is given</span>
        <ContextChips />
      </div>
      <AiStages
        stage={stage}
        tools={rows(stage)}
        short={aiResults.length > 0 && !all}
        readAs={readAs}
        blocked={blocked}
        onStage={choose}
        onAll={() => setAll(true)}
        onReadAs={read}
        onRun={(tool) => (tool.id === "read-as" ? setReadAs((open) => !open) : run(tool))}
      />
      {!aiModel && session.aiReason && <p className="cap">{session.aiReason}</p>}

      <div ref={top} className="ed-ai-top">
        <AiResults session={session} />
      </div>

      <div className="chat" aria-live="polite" aria-busy={chatBusy}>
        <Transcript
          composer={composer}
          turns={turns}
          onStop={stop}
          onResume={resume}
          onKeepWaiting={keepWaiting}
          onRetry={again}
          nextSteps={(prompt, reply) => ({
            retry_small: () => {
              armSmallModel();
              again(prompt, reply);
            },
            reword: () => composer.current?.setDraft(prompt),
            new_chat: newChat,
            reopen: thread ? () => void openThread(thread.id).catch(() => undefined) : undefined,
          })}
          onDecide={decide}
          onChanged={toEnd}
          onTryAgain={(turn, call) => {
            void decide(turn, call, false);
            void sendChat("That is not quite right. Try again, differently.");
          }}
        />

        {busy && (
          <div className="k-msg ai" style={{ justifySelf: "start" }}>
            <Working label="Writing the next part of the draft" />
          </div>
        )}
      </div>
      <PresenceSettingsSwitches />
      <span className="ed-ai-end" ref={end} />

      <div className="ed-ai-comp">
        <WayBack room="editor" />
        <Composer ref={composer} variant={phone ? "phone" : "dock"} background={pageBackground} open={contextOpen} commands={commands} globalKeys={false} disabled={!aiModel} />
        <span className="cap">
          The same conversation as the Assistant page
          {aiModel ? ` · ${aiModel}` : ""}
        </span>
      </div>
    </div>
  );
}
