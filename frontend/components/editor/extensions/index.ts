import type { AnyExtension, Extensions } from "@tiptap/core";
import { ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Dropcursor, Gapcursor, TrailingNode, UndoRedo } from "@tiptap/extensions";
import type { ComponentType } from "react";
import { schemaExtensions } from "../../../lib/editor/schema";
import { AsideView, CalloutView, CodeBlockView, DirectiveView, ImageView, RawBlockView } from "../nodeViews";
import { AiSuggestion } from "./aiSuggestion";
import { TextMarks } from "./textMarks";
import { BlockCommands } from "./blockCommands";
import { BlockFocus } from "./blockFocus";
import { DrawingAsk } from "./drawingAsk";
import { SourceView } from "./sourceView";
import { BlockEscape, BlockKeys } from "./blockKeys";
import { Bridge } from "./bridge";
import { CaseTrials } from "./caseTrials";
import { CodeResults } from "./codeResults";
import { COLUMN_MIN_WIDTH, TableCells } from "./tableCells";
import { TableLines } from "./tableLines";
import { Formulas } from "./formulas";
import { Grammar, type GrammarOptions } from "./grammar";
import { ImageUpload, type ImageUploadOptions } from "./imageUpload";
import { MarkdownPaste, type MarkdownPasteOptions } from "./markdownPaste";
import { PastedLink } from "./pastedLink";
import { Presence } from "./presence";
import { SmartQuotes } from "./smartQuotes";
import { Typewriter } from "./typewriter";
import { LineHint } from "./lineHint";
import { WritingKeys } from "./writingKeys";
import { SlashTrigger, WikilinkTrigger, type TriggerOptions } from "./suggestions";

const VIEWS: Record<string, ComponentType<ReactNodeViewProps>> = {
  callout: CalloutView,
  aside: AsideView,
  codeBlock: CodeBlockView,
  image: ImageView,
  directive: DirectiveView,
  rawBlock: RawBlockView,
};

function withView(extension: AnyExtension): AnyExtension {
  if (extension.name === "table") return extension.configure({ cellMinWidth: COLUMN_MIN_WIDTH });
  const view = VIEWS[extension.name];
  if (!view || extension.type !== "node") return extension;
  return (extension as AnyExtension & { extend: (config: object) => AnyExtension }).extend({
    addNodeView: () => ReactNodeViewRenderer(view),
  });
}

export type EditorExtensionOptions = {
  grammar: GrammarOptions;
  slash: TriggerOptions;
  wikilink: TriggerOptions;
  paste: MarkdownPasteOptions;
  images: ImageUploadOptions;
};

/** The editor: the document schema with its NodeViews, and every editing behaviour on top. */
export function editorExtensions(options: EditorExtensionOptions): Extensions {
  return [
    ...schemaExtensions().map(withView),
    UndoRedo,
    Dropcursor.configure({ class: "ProseMirror-dropcursor", width: 3, color: false }),
    Gapcursor,
    TrailingNode,
    LineHint,
    BlockFocus,
    SourceView,
    DrawingAsk,
    CaseTrials,
    Typewriter,
    SmartQuotes,
    BlockCommands,
    BlockKeys,
    BlockEscape,
    WritingKeys,
    TableCells,
    TableLines,
    Formulas,
    AiSuggestion,
    TextMarks,
    Bridge,
    CodeResults,
    Presence,
    Grammar.configure(options.grammar),
    SlashTrigger.configure(options.slash),
    WikilinkTrigger.configure(options.wikilink),
    PastedLink,
    MarkdownPaste.configure(options.paste),
    ImageUpload.configure(options.images),
  ];
}
