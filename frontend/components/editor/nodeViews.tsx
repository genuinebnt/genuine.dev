"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { NodeViewContent, NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import { runAction } from "../../lib/actions/registry";
import { type CalloutVariant } from "../../lib/editor/schema";
import { captionOf, describeBlock, parseLineRanges, soleImage } from "../../lib/editor/blocks";
import { isRunnableLanguage } from "../../lib/runCode";
import { cardsOf, CardWords } from "./CardWords";
import { Rendered } from "./Rendered";
import { ExpandButton } from "./ExpandIcon";
import { isDrawing } from "../../lib/editor/isDrawing";
import { openSourceAt } from "./extensions/sourceView";
import { DrawingView } from "./drawing/DrawingView";
import { lineOf, linePart } from "../../lib/editor/askCode";
import { isMouse } from "./talk/focusField";
import { useAskPart } from "./talk/useAskPart";
import { useCaseFix } from "./useCaseFix";
import { SourceBox } from "./SourceBox";
import { useSetAttributes } from "./useSetAttributes";
import { CodebaseBlock } from "./codebase/CodebaseBlock";
import { Select } from "../ui/Select";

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

/** `:::callout`: the title is edited in place and the body is prose; the tone is chosen on the block's bar. */
export function CalloutView(props: NodeViewProps) {
  const { node, getPos } = props;
  const setAttributes = useSetAttributes(getPos);
  const variant = (node.attrs.variant as CalloutVariant | null) ?? "warn";
  return (
    <NodeViewWrapper className={`nv-callout callout callout-${variant}`}>
      <div className="ctitle" contentEditable={false}>
        <CalloutIcon variant={variant} />
        <input {...fieldProps("text")}
          value={String(node.attrs.title ?? "")}
          placeholder="Title"
          aria-label="Callout title"
          onChange={(event) => setAttributes({ title: event.target.value })}
        />
      </div>
      <NodeViewContent className="nv-body" />
    </NodeViewWrapper>
  );
}

/** `:::aside`: a line in a character's voice. */
export function AsideView({ node, getPos }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
  return (
    <NodeViewWrapper className="nv-aside aside">
      <div className="avatar" contentEditable={false}>
        <input {...fieldProps("text")}
          value={String(node.attrs.avatar ?? "")}
          placeholder="🙂"
          aria-label="Avatar"
          onChange={(event) => setAttributes({ avatar: event.target.value })}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="who" contentEditable={false}>
          <input {...fieldProps("text")}
            value={String(node.attrs.title ?? "")}
            placeholder="Who"
            aria-label="Who says it"
            onChange={(event) => setAttributes({ title: event.target.value })}
          />
        </div>
        <NodeViewContent className="say" />
      </div>
    </NodeViewWrapper>
  );
}

/**
 * An image, with its caption typed under it as the reader will see it. Only an image on a line of its own has one: inside a
 * sentence the same words are a tooltip. An image without a caption offers one while it is selected.
 */
export function ImageView({ node, editor, getPos, selected }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
  const caption = String(node.attrs.title ?? "");
  const pos = getPos();
  const alone = pos !== undefined && soleImage(editor.state.doc.resolve(pos).parent) !== null;
  const [writing, setWriting] = useState(false);

  /** Enter goes on to a new line under the image; Escape selects the image itself. */
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const at = getPos();
    if (at === undefined) return;
    if (event.key === "Escape") {
      event.preventDefault();
      editor.chain().focus().setNodeSelection(at).run();
    } else if (event.key === "Enter") {
      event.preventDefault();
      const after = editor.state.doc.resolve(at).after();
      runAction("editor.putIn", { from: after, content: [{ type: "paragraph" }] });
    }
  };

  return (
    <NodeViewWrapper as="span" className={alone ? "nv-img shot" : "nv-img"}>
      {/* A picture of unknown size at any address: next/image cannot lay it out. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={String(node.attrs.src ?? "")} alt={String(node.attrs.alt ?? "")} data-drag-handle="" />
      {alone && (caption || selected || writing) && (
        <textarea {...areaProps("text")}
          className="nv-cap"
          rows={1}
          value={caption}
          placeholder="Write a caption"
          aria-label="Image caption"
          // A tap inside the editor's own selection does not move the focus in Chrome, and the image is selected here.
          onClick={(event) => event.currentTarget.focus()}
          onFocus={() => setWriting(true)}
          onBlur={() => setWriting(false)}
          onKeyDown={onKeyDown}
          onChange={(event) => setAttributes({ title: captionOf(event.target.value) })}
        />
      )}
    </NodeViewWrapper>
  );
}

/** A fenced code block: file name, language, highlighted lines and line numbers in its header. */
export function CodeBlockView({ node, editor, getPos }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
  const { part, tap } = useAskPart(editor, getPos);
  const proposal = useCaseFix({ node, editor, getPos });
  const language = String(node.attrs.language ?? "") || "plaintext";
  const highlight = String(node.attrs.highlight ?? "");
  const lineNumbers = node.attrs.lineNumbers !== false;
  const lit = useMemo(() => parseLineRanges(highlight), [highlight]);
  const lines = Math.max(1, node.textContent.split("\n").length);
  const asked = lineOf(part, lines);

  return (
    <NodeViewWrapper as="figure" className={`cb${lineNumbers ? "" : " nolines"}${node.attrs.wrap ? " wrap" : ""}`}>
      <div className="cb-h" contentEditable={false}>
        <input {...fieldProps("code")}
          className="fn"
          value={String(node.attrs.filename ?? "")}
          placeholder="file name"
          aria-label="File name"
          onChange={(event) => setAttributes({ filename: event.target.value || null })}
        />
        <Select
          className="cb-lang"
          mono
          ariaLabel="Language"
          value={language}
          onChange={(option) => setAttributes({ language: option === "plaintext" ? null : option })}
          options={(CODE_LANGUAGES.includes(language) ? CODE_LANGUAGES : [language, ...CODE_LANGUAGES]).map((option) => ({ value: option, label: option }))}
        />
        <span className="sp" />
        <input {...fieldProps("code")}
          className="k-inp"
          value={highlight}
          placeholder="3-6"
          aria-label="Highlighted lines"
          onChange={(event) => setAttributes({ highlight: event.target.value || null })}
        />
        <button type="button" role="switch" aria-checked={lineNumbers} className="k-switch" onClick={() => setAttributes({ lineNumbers: !lineNumbers })}>
          <span className="k-track" />
          <span className="cap">lines</span>
        </button>
        {isRunnableLanguage(language) && (
          <button
            type="button"
            role="switch"
            aria-checked={node.attrs.runnable === true}
            className="k-switch"
            onClick={() => setAttributes({ runnable: node.attrs.runnable !== true })}
          >
            <span className="k-track" />
            <span className="cap">run</span>
          </button>
        )}
        <button type="button" className="cb-cp" onClick={() => editor.storage.bridge.explainCode(node.textContent, language)}>
          ✦ explain
        </button>
        <ExpandButton editor={editor} getPos={getPos} />
      </div>
      <div className="cb-body" style={proposal ? { display: "none" } : undefined}>
        {lineNumbers && (
          // Hidden from screen readers, as numbers say nothing there: the code's own box takes a line by its number.
          <div className="cb-gutter" contentEditable={false} aria-hidden="true">
            {Array.from({ length: lines }, (_, index) => (
              <span
                key={index}
                className={[lit.has(index + 1) && "lit", asked === index + 1 && "on"].filter(Boolean).join(" ") || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => tap(linePart(index + 1), isMouse())}
              >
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
      {proposal}
    </NodeViewWrapper>
  );
}

/**
 * Any other `:::` directive: shown as the site renders it, with the words of its cards typed in place. Its bar opens its source below, and the
 * preview follows each keystroke (rendering is local, in WASM).
 */
export function DirectiveView(props: NodeViewProps) {
  if (isDrawing(props.node)) return <DrawingView {...props} />;
  if (props.node.attrs.name !== "codebase") return <SourceDirectiveView {...props} />;
  return <CodebaseBlock {...props} fallback={(notice) => <SourceDirectiveView {...props} notice={notice} />} />;
}

/** A directive edited as its source; `notice` says why, when the block has a form that cannot open it. */
function SourceDirectiveView({ node, selected, editor, getPos, notice }: NodeViewProps & { notice?: ReactNode }) {
  const setAttributes = useSetAttributes(getPos);
  const source = String(node.attrs.source ?? "");
  const { name } = describeBlock(node);
  const directive = String(node.attrs.name ?? "");
  const cards = useMemo(() => cardsOf(directive, source), [directive, source]);
  const change = (next: string) => setAttributes({ source: next });
  const open = useEditorState({ editor, selector: ({ editor: e }) => openSourceAt(e.state) !== null && openSourceAt(e.state) === getPos() });
  // Closing the source removes what had the focus, so the text takes it back.
  const done = () => {
    editor.commands.closeSource();
    editor.view.focus();
  };

  return (
    <NodeViewWrapper className="nv-dir" data-drag-handle="">
      <div contentEditable={false}>
        {selected && notice && (
          <>
            {notice}
            <button
              type="button"
              className="k-btn xs ghost"
              onClick={() => {
                const pos = getPos();
                if (open) done();
                else if (typeof pos === "number") runAction("editor.openCode", { pos });
              }}
            >
              {open ? "✕ Close" : "Edit source"}
            </button>
          </>
        )}
        {cards ? <CardWords cards={cards} selected={selected} editor={editor} getPos={getPos} onChange={change} /> : <Rendered markdown={source} />}
        {open && <SourceBox source={source} label={`${name} source`} onChange={change} onDone={done} editor={editor} getPos={getPos} />}
      </div>
    </NodeViewWrapper>
  );
}

/** Markdown the codec keeps verbatim (raw HTML, footnote definitions): its source, editable. */
export function RawBlockView({ node, selected, getPos }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
  const source = String(node.attrs.source ?? "");
  return (
    <NodeViewWrapper className="nv-raw nv-dir">
      <div contentEditable={false}>
        {selected ? (
          <textarea {...areaProps("code")}
            value={source}
            aria-label="Raw Markdown"
            onChange={(event) => setAttributes({ source: event.target.value })}
            onKeyDown={(event) => event.stopPropagation()}
          />
        ) : (
          <pre>{source}</pre>
        )}
      </div>
    </NodeViewWrapper>
  );
}
