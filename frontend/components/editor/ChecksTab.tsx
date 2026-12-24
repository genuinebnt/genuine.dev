"use client";

import type { CSSProperties, ReactNode } from "react";
import CountUp from "../ui/CountUp";
import type { Check } from "../../lib/editor/checks";
import { MODEL_FIXED_KINDS, type StyleKind } from "../../lib/editor/styleChecks";
import { disabledStyleRules, STYLE_RULES } from "../../lib/editor/styleSettings";
import { activeVoiceSample, usual } from "../../lib/editor/voice";
import { runCheckAction } from "./aiTasks";
import { BlockUpgrades } from "./BlockUpgrades";
import { ChecksList } from "./ChecksList";
import { CodeBlocksGroup } from "./CodeBlocksGroup";
import { EditorInsights } from "./EditorInsights";
import { Fold } from "./Fold";
import { runStylePass } from "./passTools";
import { ReaderPass } from "./ReaderPass";
import { ReadyCard } from "./ReadyCard";
import { SheetRow } from "./SheetRow";
import { SplitCard } from "./SplitCard";
import type { EditorSession } from "./useEditorSession";
import { usePasses } from "./usePasses";
import { VisualPassCard } from "./VisualPassCard";
import { FestivalLayer } from "../FestivalLayer";

/** Padding words can be fixed in one go; what the other rules find is looked at one by one. */
const FIXED_AT_ONCE: ReadonlySet<StyleKind> = new Set(["hedging"]);

/** The style rows' buttons act on the document only, so they need none of the layout hooks a check's button can ask for. */
const noUi = { focusField: () => {}, showLine: () => {}, compareRepeat: () => {} };

/** The Checks tab: whether the document can go out, what was found, its numbers, and behind closed sections its style and code. */
export function ChecksTab({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
  const { codeBlocks, visualPass, split, styleCounts } = session;
  const passes = usePasses(session);
  const toTest = codeBlocks.targets.length;
  const styleTotal = Object.values(styleCounts ?? {}).reduce((sum, count) => sum + count, 0);
  return (
    <div className="ed-sheet">
      <ReadyCard session={session} passes={passes} onPass={(pass) => passes.dispatch({ type: "pick", pass })} />
      <ChecksList session={session} passes={passes} onAction={onAction} />
      {session.fields.slug && <EditorInsights slug={session.fields.slug} />}
      <BlockUpgrades session={session} />
      <Numbers session={session} />
      <ReaderPass session={session} />
      <div className="ed-group">
        {styleCounts && (
          <Fold id="style" icon="style" title="Writing style" hint={styleTotal ? `${styleTotal} to look at` : "Clean"}>
            <WritingStyle session={session} counts={styleCounts} />
          </Fold>
        )}
        {codeBlocks.hasCode && (
          <Fold id="code" icon="code" title="Code blocks" hint={toTest ? `${toTest} readers can run` : "Run and fix them all at once"} held={codeBlocks.testing || codeBlocks.fix !== null}>
            <CodeBlocksGroup session={session} />
          </Fold>
        )}
        <Fold id="reshape" icon="reshape" title="Reshape the post" hint="Richer blocks, or a series" held={visualPass.state.phase !== "idle" || split.state.phase !== "idle"}>
          <VisualPassCard session={session} onAction={onAction} />
          <SplitCard session={session} />
        </Fold>
      </div>
      <FestivalLayer />
    </div>
  );
}

function WritingStyle({ session, counts }: { session: EditorSession; counts: Partial<Record<StyleKind, number>> }) {
  const { editor, drift } = session;
  const rules = STYLE_RULES.filter((rule) => !disabledStyleRules().has(rule.kind));
  const found = rules.filter((rule) => (counts[rule.kind] ?? 0) > 0);
  const voice = activeVoiceSample();
  const clean = [...rules.filter((rule) => !counts[rule.kind]).map((rule) => rule.label.toLowerCase()), ...(voice && drift.length === 0 ? ["your voice"] : [])];
  const forModel = MODEL_FIXED_KINDS.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
  return (
    <>
      {found.map((rule) => (
        <SheetRow key={rule.kind} name={rule.label} about={rule.hint} count={counts[rule.kind] ?? 0}>
          <button type="button" className="k-btn xs" onClick={() => (FIXED_AT_ONCE.has(rule.kind) ? editor.storage.grammar.fixAllStyle(rule.kind) : editor.storage.grammar.revealStyle(rule.kind))}>
            {FIXED_AT_ONCE.has(rule.kind) ? "Fix all" : "Review"}
          </button>
        </SheetRow>
      ))}
      {voice && drift.length > 0 && (
        <SheetRow name="Drift from your voice" about={`¶ ${drift[0].paragraph} ${drift[0].message}`} count={drift.length}>
          <button
            type="button"
            className="k-btn xs"
            data-tip={`Your usual is ${usual(voice)}`}
            onClick={() => runCheckAction(session, { kind: "rewriteToVoice", from: drift[0].from, to: drift[0].to, usualLength: drift[0].usualLength, usualGrade: drift[0].usualGrade }, true, noUi)}
          >
            Rewrite
          </button>
        </SheetRow>
      )}
      {forModel > 0 && (
        <SheetRow name="Whole-post style pass" about="Sends only the flagged sentences" count={forModel}>
          <button type="button" className="k-btn xs" onClick={() => void runStylePass(session).catch(session.aiFailed)}>
            Run
          </button>
        </SheetRow>
      )}
      {clean.length > 0 && <p className="ed-line-ok">✓ Clean: {clean.join(", ")}</p>}
    </>
  );
}

function Numbers({ session }: { session: EditorSession }) {
  const { stats, grammarOn, grammarIssues } = session;
  const voice = activeVoiceSample();
  const grammar = !grammarOn ? { value: "off" } : grammarIssues === null ? { value: "…" } : grammarIssues ? { value: grammarIssues, tone: "var(--warn)" } : { value: "✓", tone: "var(--grn)" };
  const tiles: { value: ReactNode; about: string; tone?: string }[] = [
    { value: <CountUp value={stats.words} format={(words) => Math.round(words).toLocaleString()} />, about: "words" },
    { value: stats.readingMinutes, about: "min to read" },
    ...(stats.grade !== null ? [{ value: Math.round(stats.grade), about: voice ? `grade, usually ${Math.round(voice.grade.mean)}` : "grade level" }] : []),
    { value: stats.links, about: stats.brokenLinks ? `links, ${stats.brokenLinks} broken` : stats.links ? "links, all reachable" : "links", tone: stats.brokenLinks ? "var(--bad)" : undefined },
    { about: grammarIssues ? "in grammar" : "grammar", ...grammar },
    { value: stats.headings, about: "sections" },
  ];
  return (
    <dl className="ed-nums" aria-label="Numbers">
      {tiles.map((tile) => (
        <div key={tile.about} style={tile.tone ? ({ "--c": tile.tone } as CSSProperties) : undefined}>
          <dt>{tile.about}</dt>
          <dd>{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
