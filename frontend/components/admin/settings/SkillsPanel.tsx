"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminImportSkills,
  adminRemoveSkill,
  adminSkills,
  adminSwitchSkill,
  downloadSkills,
  importLines,
  type SkillRow,
} from "../../../lib/admin/packs";
import { failureReason } from "../../../lib/admin/client";
import { Switch } from "./controls";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";

/**
 * Skills the assistant can load, with import and export (docs/redesign Agent board, "Bring a skill in, check it, then turn it
 * on"). An imported skill is checked and kept switched off; nothing reaches the assistant until the owner turns it on.
 */
export function SkillsPanel() {
  const confirm = useConfirm();
  const [skills, setSkills] = useState<SkillRow[] | null>(null);
  const [lines, setLines] = useState<ReturnType<typeof importLines>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => adminSkills().then(setSkills, () => setError("Couldn't load the skills.")), []);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(key: string, work: () => Promise<void>, failure: string) {
    setBusy(key);
    setError(null);
    try {
      await work();
      await load();
    } catch (err) {
      setError(failureReason(err, failure));
    } finally {
      setBusy(null);
    }
  }

  async function importFile(file: File) {
    await act("import", async () => setLines(importLines(await adminImportSkills(file))), "That file couldn't be imported.");
    if (fileInput.current) fileInput.current.value = "";
  }

  async function remove(name: string) {
    const ok = await confirm({ title: `Remove ${name}?`, body: "The imported skill is forgotten. You can import it again from its file.", confirmLabel: "Remove" });
    if (ok) await act(name, () => adminRemoveSkill(name), "That skill couldn't be removed.");
  }

  if (!skills) return error ? <ErrorNote>{error}</ErrorNote> : null;

  return (
    <section className="ly-pn set-pn" aria-label="Skills">
      <h5 className="ly-pnh">
        <span>Skills</span>
        <span className="pk-count">{skills.length}</span>
      </h5>
      <p className="pk-why">
        <b>A skill is words the assistant reads. It can never add a tool or a permission.</b> Import a <code>SKILL.md</code> or a zip with one folder per skill. Each one is checked and kept switched
        off until you turn it on.
      </p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <ul className="pk-list">
        {skills.map((skill) => (
          <li key={skill.name} className="pk-row">
            <span className="pk-name">{skill.name}</span>
            <span className="pk-meta">{skill.source === "built_in" ? "built in" : "imported"} · {skill.description}</span>
            {skill.source === "imported" && <Switch on={skill.on} label={`Give your assistant ${skill.name}`} disabled={busy === skill.name} onChange={(on) => void act(skill.name, () => adminSwitchSkill(skill.name, on), "The switch was not saved.")} />}
            <button type="button" className="set-btn" onClick={() => void downloadSkills(skill.name)}>
              Export
            </button>
            {skill.source === "imported" && (
              <button type="button" className="set-btn" disabled={busy === skill.name} onClick={() => void remove(skill.name)}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="pk-add-actions">
        <input ref={fileInput} type="file" accept=".md,.zip,text/markdown,application/zip" hidden onChange={(event) => event.target.files?.[0] && void importFile(event.target.files[0])} />
        <button type="button" className="k-btn" disabled={busy === "import"} onClick={() => fileInput.current?.click()}>
          Import a skill
        </button>
        <button type="button" className="set-btn" onClick={() => void downloadSkills(null)}>
          Download all (zip)
        </button>
      </div>
      {lines.length > 0 && (
        <ul className="pk-list" aria-label="What the import came to">
          {lines.map((line) => (
            <li key={line.label} className="pk-row">
              <span className="pk-name"><LineIcon name={line.ok ? "check" : "close"} size={12} /> {line.label}</span>
              <span className="pk-meta">{line.why}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
