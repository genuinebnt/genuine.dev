"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useCallback, useEffect, useState } from "react";
import BulkEditWithAi from "../../../../components/admin/editAi/BulkEditWithAi";
import InlineEdit from "../../../../components/admin/settings/InlineEdit";
import TagDescription from "../../../../components/admin/settings/TagDescription";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsList, { SettingsRow, type ListSort } from "../../../../components/admin/settings/SettingsList";
import { failureReason } from "../../../../lib/admin/client";
import {
  adminApplyTagChange,
  adminPreviewTagChange,
  adminSetTagDescription,
  adminTags,
  type TagChange,
  type TagOverview,
  type TagUse,
} from "../../../../lib/contentTools";
import { showToast } from "../../../../lib/toast";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { plural } from "../../../../lib/plural";
import ErrorNote from "../../../../components/ui/ErrorNote";

const TAG_SORTS: ListSort<TagUse>[] = [
  { id: "name", label: "A to Z", compare: (a, b) => a.tag.localeCompare(b.tag) },
  { id: "used", label: "Most used", compare: (a, b) => b.documents - a.documents || a.tag.localeCompare(b.tag) },
];

/** Settings → Tags (docs/redesign `ContentTools`): merge near-duplicates, rename or delete, always after a preview. */
export default function TagSettingsPage() {
  const confirm = useConfirm();
  const [overview, setOverview] = useState<TagOverview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [keepByGroup, setKeepByGroup] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const load = useCallback(() => {
    adminTags().then(
      (next) => {
        setOverview(next);
        setLoadError(null);
      },
      (err) => setLoadError(failureReason(err, "Try again in a moment.")),
    );
  }, []);
  useEffect(load, [load]);
  useSiteChanges(["tags"], load);

  /** Previews the documents a change would touch, asks once (typing the name for a delete), then applies it. */
  async function review(change: TagChange, verb: string, confirmLabel: string, deleting?: string) {
    setBusy(true);
    setError(null);
    try {
      const documents = await adminPreviewTagChange(change);
      const noun = documents.length === 1 ? "document" : "documents";
      const titles = documents.slice(0, 5).map((doc) => doc.title).join(", ");
      const asked = {
        title: verb,
        body: documents.length === 0 ? "No document carries it yet." : `Changes ${documents.length} ${noun}: ${titles}${documents.length > 5 ? ` and ${documents.length - 5} more` : ""}. Old tag links keep working.`,
        confirmLabel,
        cancelLabel: "Keep as is",
      };
      const ok = await confirm(deleting === undefined ? asked : { ...asked, danger: true, strength: "name", typeName: deleting });
      if (!ok) return;
      const changed = await adminApplyTagChange(change);
      showToast({ text: `${verb}: ${plural(changed, "document")} updated` });
      setSelected([]);
      load();
    } catch (e) {
      setError(failureReason(e, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Saves what the owner accepted from "Edit with AI": descriptions go straight in; renames ask once for all of them
   * after one preview, and run first so a description lands on the tag's new name.
   */
  async function saveAccepted(saves: { id: string; changes: Record<string, string> }[]) {
    const renames: TagChange[] = saves.filter((save) => save.changes.name).map((save) => ({ from: [save.id], into: save.changes.name }));
    if (renames.length > 0) {
      const previews = await Promise.all(renames.map((change) => adminPreviewTagChange(change)));
      const affected = new Set(previews.flat().map((doc) => doc.slug)).size;
      const ok = await confirm({
        title: `Rename ${plural(renames.length, "tag")}?`,
        body: `${renames.map((change) => `${change.from[0]} → ${change.into}`).join(", ")}. Changes ${plural(affected, "document")}. Old tag links keep working.`,
        confirmLabel: "Rename tags",
        cancelLabel: "Keep as is",
      });
      if (!ok) throw new Error("Nothing was saved.");
      for (const change of renames) await adminApplyTagChange(change);
    }
    for (const save of saves) {
      if (save.changes.description !== undefined) await adminSetTagDescription(save.changes.name || save.id, save.changes.description);
    }
    showToast({ text: `Saved ${plural(saves.length, "tag")}` });
    setSelected([]);
    load();
  }

  const descriptionOf = (tag: string) => overview?.descriptions.find((note) => note.tag === tag)?.description ?? "";
  const saveDescription = async (tag: string, description: string) => {
    await adminSetTagDescription(tag, description);
    setOverview((current) =>
      current && {
        ...current,
        descriptions: [...current.descriptions.filter((note) => note.tag !== tag), ...(description ? [{ tag, description }] : [])],
      },
    );
  };

  const toggle = (tag: string, on: boolean) => setSelected((all) => (on ? [...all, tag] : all.filter((t) => t !== tag)));
  const groups = overview?.near_duplicates ?? [];

  return (
    <SettingsFrame section="tags">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Tags</span>
          {overview && <span className="k-pill c k-st-pub">{`${overview.tags.length} tags · ${groups.length} to review`}</span>}
        </h5>
        {error && <ErrorNote>{error}</ErrorNote>}

        {groups.length > 0 && <div className="k-lab">Look like the same tag</div>}
        {groups.map((group, index) => {
          const keep = keepByGroup[index] ?? group[0].tag;
          const others = group.filter((use) => use.tag !== keep).map((use) => use.tag);
          return (
            <div key={group.map((use) => use.tag).join("|")} className="ct-grp">
              <div className="ct-h">
                {group.map((use: TagUse) => (
                  <span key={use.tag} className={`k-chip sm${use.tag === keep ? " on" : ""}`}>
                    {use.tag} · {use.documents}
                  </span>
                ))}
              </div>
              <div className="ct-acts">
                <span className="k-fld-l">Keep</span>
                <Select
                  ariaLabel="Tag to keep"
                  value={keep}
                  onChange={(tag) => setKeepByGroup((all) => ({ ...all, [index]: tag }))}
                  options={group.map((use) => ({ value: use.tag, label: use.tag }))}
                />
                <button
                  type="button"
                  className="k-btn go xs"
                  disabled={busy}
                  onClick={() => void review({ from: others, into: keep }, `Merging ${others.length} into ${keep}`, `Merge into ${keep}`)}
                >
                  Merge {others.length} into {keep}
                </button>
              </div>
            </div>
          );
        })}

        <div className="k-lab">All tags</div>
        {aiOpen && selected.length > 0 && (
          <BulkEditWithAi
            kind="tag"
            items={selected.map((tag) => ({ id: tag, label: tag, values: { name: tag, description: descriptionOf(tag) } }))}
            onSave={saveAccepted}
            onClose={() => setAiOpen(false)}
          />
        )}
        <SettingsList
          items={overview?.tags ?? null}
          rowKey={(use) => use.tag}
          haystack={(use) => use.tag}
          noun="tags"
          failed={loadError}
          onRetry={load}
          sorts={TAG_SORTS}
          empty={{ title: "No tags yet", text: "A tag appears here once a post carries it." }}
          actions={
            <>
              {selected.length > 0 && (
                <button type="button" className="set-btn" aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
                  ✦ Edit with AI
                </button>
              )}
              {selected.length > 1 && (
                <button type="button" className="set-btn" disabled={busy} onClick={() => void review({ from: selected.slice(1), into: selected[0] }, `Merging into ${selected[0]}`, `Merge into ${selected[0]}`)}>
                  Merge {selected.length}
                </button>
              )}
              {selected.length > 0 && (
                <button
                  type="button"
                  className="set-btn bad"
                  disabled={busy}
                  onClick={() => void review({ from: selected, into: null }, `Delete ${selected.length === 1 ? `tag “${selected[0]}”` : `${selected.length} tags`}?`, selected.length === 1 ? "Delete tag" : "Delete tags", selected.length === 1 ? selected[0] : `${selected.length} tags`)}
                >
                  Delete {selected.length === 1 ? "tag" : selected.length}
                </button>
              )}
            </>
          }
        >
          {(use) => (
            <>
            <SettingsRow selected={selected.includes(use.tag)} meta={<span className="meta">{plural(use.documents, "post")}</span>}>
              <Checkbox checked={selected.includes(use.tag)} onChange={(on) => toggle(use.tag, on)}>
                <span className="k-spoken">Select {use.tag}</span>
              </Checkbox>
              <InlineEdit
                value={use.tag}
                label={use.tag}
                onCommit={(next) => void review({ from: [use.tag], into: next }, `Renaming ${use.tag}`, "Rename tag")}
              />
            </SettingsRow>
            <TagDescription tag={use.tag} saved={descriptionOf(use.tag)} onSave={(description) => saveDescription(use.tag, description)} />
            </>
          )}
        </SettingsList>

        {overview && overview.aliases.length > 0 && (
          <>
            <div className="k-lab">Old spellings that still work</div>
            <div className="ct-chips">
              {overview.aliases.map(({ alias, tag }) => (
                <span key={alias} className="k-chip sm">
                  {alias} → {tag}
                </span>
              ))}
            </div>
          </>
        )}
        <span className="k-help">
          A merge or rename rewrites every post, TIL and page that carries the tag, and the old tag link goes to the surviving tag. Deleting only takes the tag off.
        </span>
      </section>
    </SettingsFrame>
  );
}
