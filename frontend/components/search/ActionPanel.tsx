"use client";

import { Fragment, useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { keycaps, type RowAction } from "../../lib/search/rowActions";
import { KeyHint } from "../KeyHint";
import { ACTION_ICON, Icon } from "./icons";
import { onOutsidePress } from "../../lib/outsidePress";
import { useWrittenKeys } from "../../lib/keyNames";

/** The keys of an action as keycaps: ⇧ ⌘ C. */
export function Keys({ of }: { of: string }) {
  const written = useWrittenKeys()(of);
  return (
    <span className="sp-keys">
      {(written === of ? keycaps(of) : written.split("+")).map((key) => (
        <KeyHint key={key}>{key}</KeyHint>
      ))}
    </span>
  );
}

/** The actions themselves, a line between one kind and the next. A phone shows only this, in its own sheet. */
export function ActionRows({ actions, selected, onPick, onSelect, keys }: { actions: RowAction[]; selected: number; onPick: (action: RowAction) => void; onSelect?: (index: number) => void; keys: boolean }) {
  return (
    <ul id="sp-actions" role="listbox" aria-label="Actions">
      {actions.map((action, at) => (
        <Fragment key={action.id}>
          {at > 0 && actions[at - 1].group !== action.group && <li role="presentation" className="sp-act-line" />}
          <li id={`sp-act-${at}`} role="option" aria-selected={at === selected}>
            <button type="button" tabIndex={-1} className={`sp-act${at === selected ? " on" : ""}`} onMouseMove={() => at !== selected && onSelect?.(at)} onClick={() => onPick(action)}>
              <Icon name={ACTION_ICON[action.id]} />
              <span>{action.label}</span>
              {keys && action.keys && <Keys of={action.keys} />}
            </button>
          </li>
        </Fragment>
      ))}
    </ul>
  );
}

/**
 * What a second ⌘K opens over the results: everything that can be done with the selected row or answer (`title`), with its own box
 * to find one by name. It says which row it is for, because the row itself is dimmed behind it.
 */
export function ActionPanel({
  title,
  actions,
  query,
  selected,
  results,
  onType,
  onSelect,
  onKeyDown,
  onPick,
  onClose,
}: {
  title: string;
  actions: RowAction[];
  query: string;
  selected: number;
  /** The palette's own box, which has the keyboard again once this is gone. */
  results: RefObject<HTMLInputElement | null>;
  onType: (query: string) => void;
  onSelect: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onPick: (action: RowAction) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Its button in the palette's foot closes it with its own press. Escape is the palette's, one step at a time.
  useEffect(() => onOutsidePress((target) => Boolean(panel.current?.contains(target) || target.closest("[aria-haspopup=dialog][aria-expanded=true]")), onClose), [onClose]);
  useEffect(() => {
    box.current?.focus();
    const back = results.current;
    return () => back?.focus();
  }, [results]);

  return (
    <div ref={panel} className="sp-acts" role="dialog" aria-label={`Actions for ${title}`}>
      <p className="sp-grp">{title}</p>
      {actions.length > 0 ? <ActionRows actions={actions} selected={selected} onPick={onPick} onSelect={onSelect} keys /> : <p className="sp-act-none">No action by that name</p>}
      <input
        {...fieldProps("search")}
        ref={box}
        value={query}
        onChange={(event) => onType(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Search actions…"
        aria-label="Search actions"
        role="combobox"
        aria-expanded="true"
        aria-controls="sp-actions"
        aria-activedescendant={actions.length > 0 ? `sp-act-${selected}` : undefined}
      />
    </div>
  );
}
