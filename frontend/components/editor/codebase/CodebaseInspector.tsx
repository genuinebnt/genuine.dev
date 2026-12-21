"use client";

import { setCodebaseUi } from "../../../lib/codeProject/editorUi";
import { useCodebase } from "./useCodebase";

/**
 * The Block tab for a code project. Steps, the entry file, file sizes and Checks are edited in the project
 * editor popup (board CodebaseExpand §3), where the text sits beside the code it describes, so the tab only
 * opens it.
 */
export function CodebaseInspector({ source, commit }: { source: string; commit: (source: string) => void }) {
  const { loaded } = useCodebase(source, commit);
  if (!loaded || loaded.problems.length > 0) return null;
  const { project } = loaded;
  return (
    <div className="k-fld">
      <span className="k-fld-l">Project · {project.files.length} {project.files.length === 1 ? "file" : "files"}, {project.steps.length} {project.steps.length === 1 ? "step" : "steps"}</span>
      <button type="button" className="k-btn xs" onClick={() => setCodebaseUi({ expanded: true })}>Open project editor</button>
      <span className="k-help">Write the walkthrough steps beside the code, see how much of the limits the files use, and fix what Checks finds.</span>
    </div>
  );
}
