"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import type { ProjectCommand } from "../../../lib/codeProject/commands";
import type { CodeProject } from "../../../lib/codeProject/model";
import { filterPalette, paletteItems, promptCommand, promptStart, type PaletteAction, type PromptKind } from "../../../lib/codeProject/palette";

interface CommandPaletteProps {
  project: CodeProject;
  activePath: string | null;
  onClose: () => void;
  /** Runs a row; the palette closes after it. */
  onAction: (action: Exclude<PaletteAction, { kind: "prompt" }>) => void;
  /** Runs the command a prompt's answer stands for; says whether it applied. */
  onCommand: (command: ProjectCommand) => boolean;
}

const PROMPTS: Record<PromptKind, { label: string; placeholder: string }> = {
  newFile: { label: "New file", placeholder: "src/name.rs" },
  rename: { label: "Rename to", placeholder: "new/path.rs" },
  moveTo: { label: "Move to folder", placeholder: "folder (empty for the top)" },
};

/**
 * Every command of the typed set, searchable by what it does (board "Command palette"). It lists only
 * what is allowed in the current state. A command that needs a name asks for it in the same box.
 */
export function CommandPalette({ project, activePath, onClose, onAction, onCommand }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState<PromptKind | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), [prompt]);

  // Closing hands the keyboard back to where it was (the code area), so the next shortcut still reaches the block.
  useEffect(() => {
    const before = document.activeElement;
    const block = before?.closest(".cpe");
    return () => {
      // The file may have changed meanwhile (a new file opens), so the code area is looked up again.
      requestAnimationFrame(() => {
        if (before instanceof HTMLElement && before.isConnected) before.focus();
        else block?.querySelector<HTMLElement>(".cpe-ta")?.focus();
      });
    };
  }, []);

  const rows = filterPalette(paletteItems(project, activePath), query);
  const current = Math.min(active, Math.max(0, rows.length - 1));

  // Arrowing past the visible rows would otherwise leave the highlighted one out of sight.
  useEffect(() => {
    document.getElementById(`cpe-pal-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const choose = (index: number) => {
    const item = rows[index];
    if (!item) return;
    if (item.action.kind === "prompt") {
      setPrompt(item.action.prompt);
      setQuery(promptStart(item.action.prompt, activePath));
      return;
    }
    onAction(item.action);
    onClose();
  };

  const submitPrompt = () => {
    if (!prompt) return;
    const command = promptCommand(prompt, query, activePath);
    // An answer that stands for nothing keeps the box open; a refused command says why in the status bar.
    if (command && onCommand(command)) onClose();
    else if (!command) onClose();
  };

  let lastGroup = "";
  return (
    <div
      className="qo cpe-pal"
      role="dialog"
      aria-label="Command palette"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (prompt) {
            setPrompt(null);
            setQuery("");
          } else onClose();
        }
      }}
    >
      <div className="in">
        {prompt && <span className="cpe-pal-lab">{PROMPTS[prompt].label}</span>}
        <input {...fieldProps("search")}
          ref={input}
          value={query}
          role={prompt ? undefined : "combobox"}
          aria-expanded={prompt ? undefined : true}
          aria-controls={prompt ? undefined : "cpe-pal-list"}
          aria-activedescendant={prompt || rows.length === 0 ? undefined : `cpe-pal-${current}`}
          aria-label={prompt ? PROMPTS[prompt].label : "Search commands"}
          placeholder={prompt ? PROMPTS[prompt].placeholder : "Type a command or a file"}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (prompt) submitPrompt();
              else choose(current);
            } else if (!prompt && event.key === "ArrowDown") {
              event.preventDefault();
              setActive(Math.min(rows.length - 1, current + 1));
            } else if (!prompt && event.key === "ArrowUp") {
              event.preventDefault();
              setActive(Math.max(0, current - 1));
            }
          }}
        />
      </div>
      {!prompt && (
        <div className="list" id="cpe-pal-list" role="listbox" aria-label="Commands">
          {rows.length === 0 && <div className="none">Nothing matches “{query}”</div>}
          {rows.map((item, i) => {
            const heading = item.group !== lastGroup && query.trim() === "";
            lastGroup = item.group;
            return (
              <div key={item.id}>
                {heading && <div className="grp" role="presentation">{item.group}</div>}
                <div id={`cpe-pal-${i}`} role="option" aria-selected={i === current} className={`r${i === current ? " on" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => choose(i)}>
                  <span className="nm">{item.label}</span>
                  {item.keys && <small>{item.keys}</small>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="ft"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> {prompt ? "apply" : "run"}</span><span><kbd>Esc</kbd> {prompt ? "back" : "close"}</span></div>
    </div>
  );
}
