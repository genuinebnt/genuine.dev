"use client";

import { useEditorState } from "@tiptap/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { runAction } from "../../lib/actions/registry";
import { barTarget, type BarTarget } from "../../lib/editor/blockBar";
import { describeBlock } from "../../lib/editor/blocks";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import { CALLOUT_VARIANTS } from "../../lib/editor/schema";
import { caretKind } from "../../lib/editor/composeTargets";
import { TURN_LABELS, turnTargets } from "../../lib/editor/turnTargets";
import { useDismiss } from "../../hooks/useDismiss";
import { MenuGroup, MenuRow } from "../ui/MenuRow";
import { AskList, type AskTarget } from "./AskList";
import { TrashIcon } from "./BlockIcons";
import { BlockMenu, type BlockMenuAt } from "./BlockMenu";
import { setVariant } from "./blockAssist";
import { ConvertField, convertibleFrom } from "./ConvertField";
import { drawingAskAt, isDrawing } from "./extensions/drawingAsk";
import { openSourceAt } from "./extensions/sourceView";
import { moveInMenu } from "../ui/menuFocus";
import { TONE_COLOURS } from "./nodeViews";
import { AskSheet } from "./TouchAsk";
import { turnBlock } from "./turnBlock";
import { TURN_MARKS } from "./turnMarks";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";
import LineIcon from "../ui/LineIcon";
import { blockMark } from "./BlockIcon";

/** The space between the bar and its block. */
const GAP = 8;
/** From this share of the screen's height on, a block can hide the bar above it while it is being worked on. */
const TALL = 0.6;

type Menu = "ask" | "turn" | null;

/** A press on the bar leaves the block selected and the keyboard where it was; a field still takes the focus. */
const keepSelection = (event: ReactPointerEvent | React.MouseEvent) => {
  if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) event.preventDefault();
};

/**
 * The one bar above the selected block, whatever its kind: its name, ✦ Ask, its source, Turn into, "⋯" for the rest, and
 * Delete set apart. On a block too tall for the screen it follows the scrolling, unless the block has controls of its own
 * along the top.
 */
export function BlockBar({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, composer, suggest, imageAssist } = session;
  const selected = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const target = barTarget(e.state);
      return target && { ...target, sourceOpen: openSourceAt(e.state) === target.pos, asking: drawingAskAt(e.state)?.pos === target.pos };
    },
    // Nodes are persistent: an untouched block keeps its object, so identity is enough.
    equalityFn: (a, b) => a?.node === b?.node && a?.pos === b?.pos && a?.from === b?.from && a?.to === b?.to && a?.sourceOpen === b?.sourceOpen && a?.asking === b?.asking,
  });
  const busy = composer.state.phase !== "idle" || suggest.state.phase !== "idle" || imageAssist.state.phase !== "idle";
  if (!editor || !column || !selected || busy) return null;
  // A new block starts with its menus shut.
  return <Bar key={selected.pos} session={session} column={column} target={selected} />;
}

/** The shapes this block can take: exact ones first, then what the assistant can write it as. */
function TurnMenu({ session, pos, node, close }: { session: EditorSession; pos: number; node: BarTarget["node"]; close: () => void }) {
  const range = { mode: "replace" as const, from: pos, to: pos + node.nodeSize };
  const targets = turnTargets(node);
  const convertible = convertibleFrom(session, node) !== null;
  const written = !convertible && (node.type.name === "directive" || node.type.name === "table");
  return (
    <div className="ag-menu" role="menu" aria-label="Turn this block into" onKeyDown={moveInMenu}>
      {targets.map((shape) => (
        <MenuRow
          key={shape}
          {...TURN_MARKS[shape]}
          onClick={() => {
            close();
            if (session.editor) turnBlock(session.editor, session.renderer, pos, shape);
          }}
        >
          {TURN_LABELS[shape]}
        </MenuRow>
      ))}
      {convertible && <ConvertField session={session} pos={pos} node={node} label={targets.length > 0 ? "Or another block" : "Turn into"} />}
      {written &&
        MAKE_BLOCK_OPTIONS.map((option, index) => (
          <div key={option.item.id}>
            {(index === 0 || MAKE_BLOCK_OPTIONS[index - 1].item.group !== option.item.group) && <MenuGroup>{option.item.group}</MenuGroup>}
            <MenuRow
              {...blockMark(option.item)}
              tone={option.item.tone ?? "var(--vio)"}
              note={option.item.hint.split(",")[0]}
              disabled={!session.aiModel}
              onClick={() => {
                close();
                void session.composer.run(makeBlockInstruction(option), range, { keepsWords: true, block: option.directive });
              }}
            >
              {option.item.label}
            </MenuRow>
          </div>
        ))}
    </div>
  );
}

function Bar({ session, column, target }: { session: EditorSession; column: HTMLElement; target: BarTarget & { sourceOpen: boolean; asking: boolean } }) {
  const { editor, aiModel } = session;
  const phone = usePhoneEditor();
  const [menu, setMenu] = useState<Menu>(null);
  const [more, setMore] = useState<BlockMenuAt | null>(null);
  const [frame, setFrame] = useState<{ top: number; height: number; tall: boolean } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const { pos, node, what, from, to, sourceOpen, asking } = target;

  // The lane the bar sticks within: from just above the block to its end.
  useLayoutEffect(() => {
    const dom = editor?.view.nodeDOM(pos);
    const bar = barRef.current;
    if (!(dom instanceof HTMLElement) || !bar) return;
    const measure = () => {
      const block = dom.getBoundingClientRect();
      const top = block.top - column.getBoundingClientRect().top - bar.offsetHeight - GAP;
      const height = block.height + bar.offsetHeight + GAP;
      const tall = block.height > window.innerHeight * TALL;
      setFrame((now) => (now && now.top === top && now.height === height && now.tall === tall ? now : { top, height, tall }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    for (const element of [dom, bar, column]) watch.observe(element);
    return () => watch.disconnect();
  }, [editor, column, pos, node]);

  // An open menu shuts on a press anywhere else.
  useDismiss(menu !== null, (target) => Boolean(barRef.current?.contains(target) || target.closest(".ed-ssh, .ed-ssc, .ed-pop")), () => setMenu(null));

  // Opening a menu leaves the cursor in the text, where Escape selects or leaves the block: the open menu goes first.
  useEffect(() => {
    if (!editor || menu === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !(event.target instanceof Node) || !editor.view.dom.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor, menu]);

  const asks = what === "image" || (editor !== null && quoteOf(editor.state.doc, from, to).trim() !== "");
  const canAsk = Boolean(aiModel);
  // A drawing is asked about under itself, where its boxes can be tapped while asking.
  const inPlace = isDrawing(node);

  // ⌘J asks about a block selected whole, as it does about selected words.
  useEffect(() => {
    if (!editor || !asks || !canAsk) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "j" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (!editor.isFocused && !barRef.current?.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation();
      if (inPlace) editor.commands.askDrawing(pos);
      else setMenu("ask");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor, asks, canAsk, inPlace, pos]);

  const takeInput = useCallback((panel: HTMLDivElement | null) => panel?.querySelector("input")?.focus(), []);
  if (!editor) return null;
  const description = describeBlock(node);
  const directive = node.type.name === "directive";
  const toned = node.type.name === "callout";
  // A code project is edited in its own form, which has no source box.
  const hasSource = directive && node.attrs.name !== "codebase";
  // A short block scrolls away with its bar, which would only cover it. Code and code projects have controls along their top edge.
  // While a drawing is asked about, the bar would cover the boxes to tap.
  const holds = frame?.tall && !asking && what !== "code" && node.attrs.name !== "codebase";
  const turns = what !== "code" && what !== "image" && (turnTargets(node).length > 0 || convertibleFrom(session, node) !== null || directive || what === "table");
  const ask: AskTarget = { from, to, what, inCode: what === "code", kind: caretKind(editor.state.doc, from), block: { pos } };
  const root = column.closest<HTMLElement>(".ed-ws");
  const toggle = (next: Menu) => {
    // A phone's half-height sheet would cover the list.
    if (next === "turn") editor.storage.bridge.uncoverPage();
    setMenu(menu === next ? null : next);
  };
  const askOpen = inPlace ? asking : menu === "ask";
  const toggleAsk = () => {
    if (!inPlace) return toggle("ask");
    setMenu(null);
    if (asking) editor.chain().closeDrawingAsk().focus().run();
    else runAction("editor.askDrawing", { pos });
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    setMenu(null);
    editor.commands.focus();
  };

  return (
    <div className="ed-barlane" style={frame ? ({ top: frame.top, height: frame.height } as CSSProperties) : { visibility: "hidden" }}>
      <div ref={barRef} className={`ed-bar${holds ? " holds" : ""}${toned ? " toned" : ""}`} role="toolbar" aria-label={`${description.name} block`} onMouseDown={keepSelection} onKeyDown={onKeyDown}>
        <span className="lab">{description.name}</span>
        {toned && (
          <span className="tones" role="group" aria-label="Tone">
            {CALLOUT_VARIANTS.map((tone) => (
              <button
                key={tone}
                type="button"
                className={`tone${tone === (node.attrs.variant ?? "warn") ? " on" : ""}`}
                style={{ "--c": TONE_COLOURS[tone] } as CSSProperties}
                aria-label={tone}
                data-tip={tone}
                aria-pressed={tone === (node.attrs.variant ?? "warn")}
                onClick={() => setVariant(session, pos, tone)}
              >
                <i />
              </button>
            ))}
          </span>
        )}
        {asks && (
          <button type="button" className={`k-btn xs ghost ask${askOpen ? " on" : ""}`} aria-haspopup={inPlace ? undefined : "dialog"} aria-expanded={askOpen} disabled={!canAsk} data-tip={canAsk ? undefined : (session.aiReason ?? undefined)} onClick={toggleAsk}>
            <LineIcon name="star" size={14} /> Ask
          </button>
        )}
        {hasSource && (
          <button type="button" className={`k-btn xs ghost${sourceOpen ? " on" : ""}`} onClick={() => void (sourceOpen ? editor.chain().closeSource().focus().run() : runAction("editor.openCode", { pos, window: phone }))}>
            {sourceOpen ? "Close source" : "Edit source"}
          </button>
        )}
        {turns && (
          <button type="button" className={`k-btn xs ghost${menu === "turn" ? " on" : ""}`} aria-haspopup="menu" aria-expanded={menu === "turn"} onClick={() => toggle("turn")}>
            Turn into <LineIcon name="unfold" size={12} />
          </button>
        )}
        <button
          type="button"
          className="k-btn xs ghost"
          aria-label="More for this block"
          aria-haspopup="menu"
          aria-expanded={more !== null}
          data-tip="Move, duplicate, settings"
          onClick={(event) => {
            setMenu(null);
            setMore(more ? null : { pos, anchor: event.currentTarget, fromBar: true });
          }}
        >
          <LineIcon name="more" />
        </button>
        <i className="vr" />
        <button type="button" className="k-btn xs ghost del" aria-label="Delete block" data-tip="Delete block" onClick={() => void runAction("editor.deleteBlock")}>
          <TrashIcon />
          <span className="word">Delete</span>
        </button>
        {menu === "turn" && <TurnMenu session={session} pos={pos} node={node} close={() => setMenu(null)} />}
        {menu === "ask" && !phone && (
          <div ref={takeInput} className="ed-askpop" role="dialog" aria-label="Ask about the block">
            <AskList session={session} selection={ask} onClose={() => setMenu(null)} />
          </div>
        )}
      </div>
      {menu === "ask" && phone && root && <AskSheet session={session} selection={ask} root={root} onClose={() => setMenu(null)} />}
      {more && <BlockMenu session={session} at={more} onClose={() => setMore(null)} />}
    </div>
  );
}
