"use client";

import { useState } from "react";
import { useAssistantOn } from "../../../lib/agent/available";
import { blockAiActions, explainQuestion } from "../../../lib/editor/blockMenu";
import { CODE_EDITS, CONVERT_LANGUAGES } from "../../../lib/editor/codeActions";
import { MAKE_BLOCK_OPTIONS } from "../../../lib/editor/compose";
import { caretKind } from "../../../lib/editor/composeTargets";
import type { SelectionKind } from "../../../lib/editor/selectionActions";
import { toolById, toolsFor } from "../../../lib/editor/tools";
import { errorDigest } from "../../../lib/runnerReport";
import { MenuDivider, MenuGroup, MenuRow } from "../../ui/MenuRow";
import { takeLostFocus } from "../../ui/menuFocus";
import { askAboutSelection } from "../askAbout";
import { blockMark } from "../BlockIcon";
import { runnerErrorAt, sortTable, tableColumns } from "../blockAssist";
import type { Item } from "../extensions/itemTalks";
import { Popover } from "../Popover";
import { runTool } from "../runTool";
import type { EditorSession } from "../useEditorSession";
import { ADD_COLUMN, blockTask, blockWants, codeTask, directiveOf, FIX_ERROR, languageTask, makeTask, THREE_VERSIONS } from "./itemTasks";
import type { Task } from "./task";

type View = "all" | "make" | "tools" | "convert" | "sort";
const TITLES: Record<Exclude<View, "all">, string> = { make: "Make a block", tools: "Tools", convert: "Convert to", sort: "Sort by" };

/** Everything else that can be done with an item, behind "More" in its box: the actions of its kind, the tools, and the assistant's panel. */
export function AskMenu({ session, item, kind, anchor, onClose }: { session: EditorSession; item: Item; kind: SelectionKind; anchor: HTMLElement; onClose: () => void }) {
  const { editor, talks } = session;
  const [view, setView] = useState<View>("all");
  // Rewrites need only a model; anything answered in the assistant's panel needs the assistant switched on too.
  const panelOn = useAssistantOn();
  const [block] = item.blocks;
  const { doc, selection } = editor.state;
  // Words selected in the item are what a tool is about; without them it is the whole item, from inside it where it has an inside.
  const isWithin = !selection.empty && selection.from > item.from && selection.to < item.to;
  const range = isWithin ? { from: selection.from, to: selection.to } : block.isAtom || kind === "image" ? { from: item.from, to: item.to } : { from: item.from + 1, to: item.to - 1 };
  const place = caretKind(doc, range.from);

  const then = (run: () => void) => () => {
    onClose();
    run();
  };
  const ask = (task: Task) => then(() => talks.go(task));
  /** A tool shows its own card or asks in this box; an empty box is in its way. */
  const tool = (id: string, label?: string) => {
    const found = toolById(id);
    return (
      found && (
        <MenuRow key={id} icon="star" className={found.hint ? "told" : undefined} note={found.hint} onClick={then(() => runTool(session, found, range))}>
          {label ?? found.label}
        </MenuRow>
      )
    );
  };
  const onward = (label: string, next: View, note?: string, disabled = false) => (
    <MenuRow key={next} icon={next === "tools" ? "wrench" : next === "make" ? "blocks" : next === "convert" ? "code" : "down"} note={note ?? "›"} disabled={disabled} onClick={() => setView(next)}>
      {label}
    </MenuRow>
  );
  const inPanel = (asked: string, label: string) => (
    <MenuRow key={label} icon="chat" note={panelOn ? undefined : "assistant is off"} disabled={!panelOn} onClick={then(() => askAboutSelection(session, kind, range, asked))}>
      {label}
    </MenuRow>
  );

  const rows = () => {
    switch (kind) {
      case "code":
        return (
          <>
            {tool("explain-code", "Explain")}
            {CODE_EDITS.map(({ id, label }) => (
              <MenuRow key={id} icon="star" onClick={ask(codeTask(id))}>
                {label}
              </MenuRow>
            ))}
            <MenuRow icon="star" note="three versions" onClick={ask(THREE_VERSIONS)}>
              Suggest
            </MenuRow>
            {tool("add-test", "Add a test")}
            {tool("state-matrix", "Missing cases")}
            {onward("Convert", "convert", "to another language")}
            <MenuRow icon="bug" onClick={then(() => talks.set({ part: null, wants: { ...FIX_ERROR, line: errorDigest(runnerErrorAt(session, item.from + 1) ?? "") } }))}>
              Fix this error
            </MenuRow>
            {onward("Tools", "tools")}
          </>
        );
      case "image":
        return null;
      case "table":
        return (
          <>
            {tool("table-summary", "Summarise")}
            <MenuRow icon="plus" onClick={then(() => talks.set({ wants: ADD_COLUMN }))}>
              Add a column
            </MenuRow>
            {onward("Sort", "sort", undefined, block.childCount < 3)}
          </>
        );
      case "directive": {
        const name = directiveOf(block);
        // Turn into and Fix its arguments are the block's own bar and tab.
        return blockAiActions(name)
          .filter(({ id }) => id !== "turn_into" && id !== "fix_args")
          .map((action) =>
            action.id === "explain" ? (
              inPanel(explainQuestion(name), action.label)
            ) : (
              <MenuRow key={action.label} icon="star" onClick={action.asks ? then(() => talks.set({ wants: blockWants(name, action) })) : ask(blockTask(name, action))}>
                {action.label}
              </MenuRow>
            ),
          );
      }
      default:
        return (
          <>
            {onward("Make a block", "make", "callout, table, steps")}
            {onward("Tools", "tools", String(toolsFor(place, true).filter((one) => !one.strip).length))}
          </>
        );
    }
  };

  const under = () => {
    switch (view) {
      case "make":
        return MAKE_BLOCK_OPTIONS.map((option, index) => (
          <div key={option.item.id}>
            {(index === 0 || MAKE_BLOCK_OPTIONS[index - 1].item.group !== option.item.group) && <MenuGroup>{option.item.group}</MenuGroup>}
            <MenuRow {...blockMark(option.item)} tone={option.item.tone ?? "var(--vio)"} onClick={ask(makeTask(option))}>
              {option.item.label}
            </MenuRow>
          </div>
        ));
      case "tools":
        return toolsFor(place, true).filter((one) => !one.strip).map(({ id }) => tool(id));
      case "convert":
        return CONVERT_LANGUAGES.map((language) => (
          <MenuRow key={language} icon="code" onClick={ask(languageTask(language))}>
            {language}
          </MenuRow>
        ));
      case "sort":
        return tableColumns(block).flatMap((column, index) =>
          (["ascending", "descending"] as const).map((direction) => (
            <MenuRow
              key={`${column}-${direction}`}
              icon={direction === "ascending" ? "up" : "down"}
              onClick={then(() => {
                if (!sortTable(session, item.from, index, direction)) session.notify({ icon: "check", tone: "var(--dim)", text: "Already in that order" });
              })}
            >
              {column}
            </MenuRow>
          )),
        );
    }
  };

  return (
    <Popover anchor={anchor} onClose={onClose} className="ed-list" menu="More to ask or do">
      <div ref={takeLostFocus} key={view}>
        {view === "all" ? (
          <>
            {rows()}
            <MenuDivider />
            {inPanel("", "Ask in the assistant")}
          </>
        ) : (
          <>
            <MenuRow icon="previous" onClick={() => setView("all")}>
              {TITLES[view]}
            </MenuRow>
            <MenuDivider />
            {under()}
          </>
        )}
      </div>
    </Popover>
  );
}
