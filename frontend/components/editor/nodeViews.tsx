"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NodeViewContent, NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import { CALLOUT_VARIANTS, type CalloutVariant } from "../../lib/editor/schema";
import { parseLineRanges } from "../../lib/editor/blocks";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { describeBlock } from "../../lib/editor/blocks";
import { isRunnableLanguage } from "../../lib/runCode";
import { Rendered } from "./Rendered";
import { CodebaseBlock } from "./codebase/CodebaseBlock";
import { Popover } from "./Popover";

/** The callout tones and the colour each is drawn in (Editor board, the callout's `.nv-bar`). */
export const TONE_COLOURS: Record<CalloutVariant, string> = {
  warn: "var(--warn)",
  info: "var(--fnc)",
  tip: "var(--grn)",
  success: "oklch(0.74 0.14 145)",
  danger: "var(--bad)",
  note: "var(--dim)",
};

/** Languages offered in a code block's picker; any other fence language is kept as written. */
export const CODE_LANGUAGES = [
  "plaintext", "rust", "typescript", "javascript", "python", "go", "sql", "bash", "json", "yaml", "toml",
  "markdown", "html", "css", "c", "cpp", "java", "diff", "ansi",
];

/** Whether the selection is anywhere inside this NodeView's node. */
function useInside({ editor, getPos, node }: Pick<NodeViewProps, "editor" | "getPos" | "node">): boolean {
  return useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const pos = getPos();
      if (typeof pos !== "number") return false;
      const { from, to } = current.state.selection;
      return from >= pos && to <= pos + node.nodeSize;
    },
  });
}

function CalloutIcon({ variant }: { variant: CalloutVariant }) {
  if (variant === "tip" || variant === "success") {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3.5 8.5 3 3 6-7" />
      </svg>
    );
  }
  if (variant === "info" || variant === "note") {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="6" />
        <path d="M8 7.5v4M8 5v.01" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M8 2 14.5 13.5h-13z" />
      <path d="M8 6.5v3M8 11.5v.01" />
    </svg>
  );
}

/** `:::callout`: tone and title edited in place, the body is prose. */
export function CalloutView(props: NodeViewProps) {
  const { node, updateAttributes } = props;
  const inside = useInside(props);
  const variant = (node.attrs.variant as CalloutVariant | null) ?? "warn";
  return (
    <NodeViewWrapper className={`nv-callout callout callout-${variant}`}>
      {inside && (
        <div className="nv-bar" contentEditable={false}>
          <span className="lab">Tone</span>
          {CALLOUT_VARIANTS.map((tone) => (
            <button
              key={tone}
              type="button"
              className={`tone${tone === variant ? " on" : ""}`}
              style={{ "--c": TONE_COLOURS[tone] } as React.CSSProperties}
              aria-label={tone}
              aria-pressed={tone === variant}
              onClick={() => updateAttributes({ variant: tone })}
            >
              <i />
            </button>
          ))}
        </div>
      )}
      <div className="ctitle" contentEditable={false}>
        <CalloutIcon variant={variant} />
        <input {...fieldProps("text")}
          value={String(node.attrs.title ?? "")}
          placeholder="Title"
          aria-label="Callout title"
          onChange={(event) => updateAttributes({ title: event.target.value })}
        />
      </div>
      <NodeViewContent className="nv-body" />
    </NodeViewWrapper>
  );
}

/** `:::aside`: a line in a character's voice. */
export function AsideView({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper className="nv-aside aside">
      <div className="avatar" contentEditable={false}>
        <input {...fieldProps("text")}
          value={String(node.attrs.avatar ?? "")}
          placeholder="🙂"
          aria-label="Avatar"
          onChange={(event) => updateAttributes({ avatar: event.target.value })}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="who" contentEditable={false}>
          <input {...fieldProps("text")}
            value={String(node.attrs.title ?? "")}
            placeholder="Who"
            aria-label="Who says it"
            onChange={(event) => updateAttributes({ title: event.target.value })}
          />
        </div>
        <NodeViewContent className="say" />
      </div>
    </NodeViewWrapper>
  );
}

/** A fenced code block: file name, language, highlighted lines and line numbers in its header. */
export function CodeBlockView({ node, updateAttributes, editor }: NodeViewProps) {
  const [picking, setPicking] = useState<HTMLElement | null>(null);
  const language = String(node.attrs.language ?? "") || "plaintext";
  const highlight = String(node.attrs.highlight ?? "");
  const lineNumbers = node.attrs.lineNumbers !== false;
  const lit = useMemo(() => parseLineRanges(highlight), [highlight]);
  const lines = Math.max(1, node.textContent.split("\n").length);

  return (
    <NodeViewWrapper as="figure" className={`cb${lineNumbers ? "" : " nolines"}${node.attrs.wrap ? " wrap" : ""}`}>
      <div className="cb-h" contentEditable={false}>
        <input {...fieldProps("code")}
          className="fn"
          value={String(node.attrs.filename ?? "")}
          placeholder="file name"
          aria-label="File name"
          onChange={(event) => updateAttributes({ filename: event.target.value || null })}
        />
        <button type="button" className="k-selbtn" onClick={(event) => setPicking(picking ? null : event.currentTarget)} aria-haspopup="menu" aria-expanded={picking !== null} aria-label={`Language: ${language}`}>
          {language}
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m3 4.5 3 3 3-3" />
          </svg>
        </button>
        <span className="sp" />
        <input {...fieldProps("code")}
          className="k-inp"
          value={highlight}
          placeholder="3-6"
          aria-label="Highlighted lines"
          onChange={(event) => updateAttributes({ highlight: event.target.value || null })}
        />
        <button type="button" role="switch" aria-checked={lineNumbers} className="k-switch" onClick={() => updateAttributes({ lineNumbers: !lineNumbers })}>
          <span className="k-track" />
          <span className="cap">lines</span>
        </button>
        {isRunnableLanguage(language) && (
          <button
            type="button"
            role="switch"
            aria-checked={node.attrs.runnable === true}
            className="k-switch"
            onClick={() => updateAttributes({ runnable: node.attrs.runnable !== true })}
          >
            <span className="k-track" />
            <span className="cap">run</span>
          </button>
        )}
        <button type="button" className="cb-cp" onClick={() => editor.storage.bridge.explainCode(node.textContent, language)}>
          ✦ explain
        </button>
      </div>
      {picking && (
        <Popover anchor={picking} onClose={() => setPicking(null)} className="ed-list" menu="Code language">
          {(CODE_LANGUAGES.includes(language) ? CODE_LANGUAGES : [language, ...CODE_LANGUAGES]).map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === language}
              className={option === language ? "on" : ""}
              onClick={() => {
                updateAttributes({ language: option === "plaintext" ? null : option });
                setPicking(null);
              }}
            >
              {option}
            </button>
          ))}
        </Popover>
      )}
      <div className="cb-body">
        {lineNumbers && (
          <div className="cb-gutter" contentEditable={false} aria-hidden="true">
            {Array.from({ length: lines }, (_, index) => (
              <span key={index} className={lit.has(index + 1) ? "hl" : undefined}>
                {index + 1}
              </span>
            ))}
          </div>
        )}
        <pre>
          {/* NodeViewContent sets `white-space: pre-wrap` inline, which no stylesheet rule can undo. */}
          <NodeViewContent<"code"> as="code" style={{ whiteSpace: node.attrs.wrap ? "pre-wrap" : "pre" }} />
        </pre>
      </div>
    </NodeViewWrapper>
  );
}

/**
 * Any other `:::` directive: shown as the site renders it. Selected, its source opens below for
 * editing and the preview follows each keystroke (rendering is local, in WASM).
 */
export function DirectiveView(props: NodeViewProps) {
  if (props.node.attrs.name !== "codebase") return <SourceDirectiveView {...props} />;
  return <CodebaseBlock {...props} fallback={(notice) => <SourceDirectiveView {...props} notice={notice} />} />;
}

/** A directive edited as its source; `notice` says why, when the block has a form that cannot open it. */
function SourceDirectiveView({ node, selected, updateAttributes, editor, getPos, notice }: NodeViewProps & { notice?: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const source = String(node.attrs.source ?? "");
  const { name } = describeBlock(node);
  const open = editing && selected;

  return (
    <NodeViewWrapper className="nv-dir" data-drag-handle="">
      {selected && (
        <div className="nv-bar" contentEditable={false}>
          <span className="lab">{name}</span>
          <button type="button" className={`k-btn xs ghost${open ? " on" : ""}`} onClick={() => setEditing(!open)}>
            {open ? "Done" : "Edit source"}
          </button>
          <button
            type="button"
            className="k-btn xs ghost"
            aria-label="Delete block"
            onClick={() => {
              const pos = getPos();
              if (typeof pos === "number") editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
            }}
          >
            ⌫
          </button>
        </div>
      )}
      <div contentEditable={false}>
        {selected && notice}
        <Rendered markdown={source} />
        {open && (
          <textarea {...areaProps("code")}
            value={source}
            aria-label={`${name} source`}
            autoFocus
            onChange={(event) => updateAttributes({ source: event.target.value })}
            onKeyDown={(event) => {
              // Keys typed here belong to the textarea, not the editor's shortcuts.
              event.stopPropagation();
              if (event.key === "Escape") setEditing(false);
            }}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}

/** Markdown the codec keeps verbatim (raw HTML, footnote definitions): its source, editable. */
export function RawBlockView({ node, selected, updateAttributes }: NodeViewProps) {
  const source = String(node.attrs.source ?? "");
  return (
    <NodeViewWrapper className="nv-raw nv-dir">
      <div contentEditable={false}>
        {selected ? (
          <textarea {...areaProps("code")}
            value={source}
            aria-label="Raw Markdown"
            onChange={(event) => updateAttributes({ source: event.target.value })}
            onKeyDown={(event) => event.stopPropagation()}
          />
        ) : (
          <pre>{source}</pre>
        )}
      </div>
    </NodeViewWrapper>
  );
}
