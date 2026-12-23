"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { highlightMarkdown, lineAndColumn, offsetOfLine } from "../../lib/editor/markdownLines";
import { MarkdownAssist } from "./MarkdownAssist";
import type { EditorSession } from "./useEditorSession";

const ROUND_TRIP_DELAY_MS = 600;

/**
 * The Markdown view: the body as text, coloured line by line, typed into a transparent
 * textarea laid over the colours (Editor board, `.mdsrc`). The status line says where the
 * cursor is and whether the text survives a trip through the editor unchanged.
 */
export function MarkdownView({
  session,
  jumpLine,
  onJumped,
  onWhere,
}: {
  session: EditorSession;
  /** A line to put the cursor on, from a check that names one. */
  jumpLine: number | null;
  onJumped: () => void;
  onWhere: (where: string) => void;
}) {
  const { markdownText, editMarkdown, readMarkdown, renderer, editor } = session;
  const text = markdownText ?? "";
  const area = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState({ start: 0, end: 0, dragging: false });
  const [roundTrips, setRoundTrips] = useState<boolean | null>(null);
  const lines = useMemo(() => highlightMarkdown(text), [text]);
  const current = lineAndColumn(text, cursor);

  // The editor normalises some spellings (`*` lists become `-`); saying so before a switch
  // back is kinder than a surprise diff.
  useEffect(() => {
    if (!editor) return;
    const timer = window.setTimeout(() => {
      try {
        const again = renderer.serialize(editor.schema.nodeFromJSON(renderer.parse(text)));
        setRoundTrips(again.trim() === text.trim());
      } catch {
        setRoundTrips(false);
      }
    }, ROUND_TRIP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text, renderer, editor]);

  useEffect(() => {
    const trip = roundTrips === null ? "" : roundTrips ? " · markdown round-trips" : " · the editor rewrites some of this on switch";
    onWhere(`Ln ${current.line}, Col ${current.column}${trip}`);
  }, [current.line, current.column, roundTrips, onWhere]);

  useLayoutEffect(() => {
    if (jumpLine === null || !area.current) return;
    const offset = offsetOfLine(text, jumpLine);
    area.current.focus();
    area.current.setSelectionRange(offset, offset);
    setCursor(offset);
    area.current.closest(".mdsrc-wrap")?.querySelector(`[data-line="${jumpLine}"]`)?.scrollIntoView({ block: "center" });
    onJumped();
  }, [jumpLine, text, onJumped]);

  const track = () => {
    const field = area.current;
    setCursor(field?.selectionStart ?? 0);
    setSelected((now) => ({ ...now, start: field?.selectionStart ?? 0, end: field?.selectionEnd ?? 0 }));
  };

  // A drag in progress is not a finished selection: the tooltip waits for the mouse to come up.
  useEffect(() => {
    const up = () => setSelected((now) => (now.dragging ? { ...now, dragging: false } : now));
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  // A panel's button works on the document behind this view, so that has to hold the text before the click lands. A tap on a phone
  // does not take the focus from the field, so leaving it is not enough of a sign.
  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (event.target !== area.current) readMarkdown();
    };
    window.addEventListener("pointerdown", onPress, true);
    return () => window.removeEventListener("pointerdown", onPress, true);
  }, [readMarkdown]);

  return (
    <div className="mdsrc-wrap" data-page-scroll>
      <div className="mdsrc">
        {lines.map((tokens, index) => (
          <div key={index} className={`ln${index + 1 === current.line ? " cur" : ""}`} data-line={index + 1}>
            <span className="g">{index + 1}</span>
            <span className="tx">
              {tokens.map((token, at) => (token.kind ? <span key={at} className={token.kind}>{token.text}</span> : token.text))}
              {tokens.every((token) => !token.text) && " "}
            </span>
          </div>
        ))}
        <textarea {...areaProps("code")}
          ref={area}
          aria-label="Markdown"
          value={text}
          onChange={(event) => {
            editMarkdown(event.target.value);
            setCursor(event.target.selectionStart);
          }}
          onBlur={readMarkdown}
          onSelect={track}
          onMouseDown={() => setSelected((now) => ({ ...now, dragging: true }))}
          onKeyUp={track}
          onClick={track}
          onKeyDown={(event) => {
            // Tab indents, as in any code editor, instead of leaving the field.
            if (event.key !== "Tab") return;
            event.preventDefault();
            const target = event.currentTarget;
            const { selectionStart, selectionEnd } = target;
            editMarkdown(`${text.slice(0, selectionStart)}  ${text.slice(selectionEnd)}`);
            window.requestAnimationFrame(() => target.setSelectionRange(selectionStart + 2, selectionStart + 2));
          }}
        />
        <MarkdownAssist session={session} text={text} area={area} selection={selected} onEdit={editMarkdown} />
      </div>
    </div>
  );
}
