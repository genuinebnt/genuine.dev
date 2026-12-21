"use client";

import type { CodeHandler } from "../../lib/editor/tools";
import { CodeExplainCard } from "./CodeExplainCard";
import { ErrorDecoderCard } from "./ErrorDecoderCard";
import { TypesDiagramCard } from "./TypesDiagramCard";
import { VersionStampCard } from "./VersionStampCard";
import type { CodeContext, EditorSession } from "./useEditorSession";

/** The card for one of the code tools (§64.3), by the handler name the registry gives it. */
export function CodeToolCard({ session, tool, code, onClose }: { session: EditorSession; tool: CodeHandler; code: CodeContext; onClose: () => void }) {
  switch (tool) {
    case "types-diagram":
      return <TypesDiagramCard session={session} code={code} onClose={onClose} />;
    case "version-stamp":
      return <VersionStampCard session={session} code={code} onClose={onClose} />;
    case "error-decoder":
      return <ErrorDecoderCard session={session} code={code} onClose={onClose} />;
    case "command":
    case "regex":
    case "complexity":
      return <CodeExplainCard session={session} mode={tool} code={code} onClose={onClose} />;
  }
}
