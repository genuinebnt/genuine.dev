"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { failureReason } from "../../../../lib/admin/client";
import {
  adminApplyTagChange,
  adminPreviewTagChange,
  adminTags,
  type AffectedDocument,
  type TagChange,
  type TagOverview,
  type TagUse,
} from "../../../../lib/contentTools";
import { showToast } from "../../../../lib/toast";

/** A change the owner asked for, with the documents it would touch, waiting for confirmation. */
type Pending = { change: TagChange; verb: string; documents: AffectedDocument[] };

/** Settings → Tags (docs/redesign `ContentTools`): merge near-duplicates, rename or delete, always after a preview. */
export default function TagSettingsPage() {
  const [overview, setOverview] = useState<TagOverview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [keepByGroup, setKeepByGroup] = useState<Record<number, string>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    adminTags().then(setOverview, () => setError("Couldn't load tags."));
  }, []);
  useEffect(load, [load]);

  async function review(change: TagChange, verb: string) {
    setBusy(true);
    setError(null);
    try {
      setPending({ change, verb, documents: await adminPreviewTagChange(change) });
    } catch (e) {
      setError(failureReason(e, "Couldn't preview that change."));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      const changed = await adminApplyTagChange(pending.change);
      showToast({ text: `${pending.verb}: ${changed} ${changed === 1 ? "document" : "documents"} updated` });
      setPending(null);
      setSelected([]);
      setRenaming(null);
      load();
    } catch (e) {
      setError(failureReason(e, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (tag: string, on: boolean) => setSelected((all) => (on ? [...all, tag] : all.filter((t) => t !== tag)));
  const groups = overview?.near_duplicates ?? [];

  return (
    <SettingsFrame section="tags">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Tags</span>
          <span className="k-pill c k-st-pub">
            {overview ? `${overview.tags.length} tags · ${groups.length} to review` : "loading"}
          </span>
        </h5>
        {error && <span className="k-help err">{error}</span>}

        {pending && (
          <div className="ct-grp" role="region" aria-label="Review the change">
            <div className="k-lab">
              {pending.verb} changes {pending.documents.length} {pending.documents.length === 1 ? "document" : "documents"}
            </div>
            {pending.documents.slice(0, 8).map((doc) => (
              <div key={doc.slug} className="ct-row">
                <span>{doc.title}</span>
                <span className="n">{doc.status}</span>
              </div>
            ))}
            {pending.documents.length > 8 && <span className="k-help">and {pending.documents.length - 8} more</span>}
            <div className="ct-acts">
              <button type="button" className="k-btn go xs" disabled={busy} onClick={() => void confirm()}>
                Apply
              </button>
              <button type="button" className="k-btn xs" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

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
                  onClick={() => void review({ from: others, into: keep }, `Merging ${others.length} into ${keep}`)}
                >
                  Merge {others.length} into {keep}
                </button>
              </div>
            </div>
          );
        })}

        <div className="k-lab">All tags</div>
        {overview?.tags.map((use) => (
          <div key={use.tag} className="ct-row">
            <Checkbox checked={selected.includes(use.tag)} onChange={(on) => toggle(use.tag, on)}>
              {use.tag}
            </Checkbox>
            <span className="n">{use.documents}</span>
          </div>
        ))}
        {overview && overview.tags.length === 0 && <span className="k-help">No post carries a tag yet.</span>}

        {selected.length > 0 && (
          <div className="ct-acts">
            {selected.length === 1 && renaming === null && (
              <button type="button" className="k-btn xs" onClick={() => setRenaming(selected[0])}>
                Rename…
              </button>
            )}
            {selected.length === 1 && renaming !== null && (
              <>
                <input
                  className="k-inp mono"
                  aria-label="New tag name"
                  value={renaming}
                  onChange={(e) => setRenaming(e.target.value)}
                />
                <button
                  type="button"
                  className="k-btn go xs"
                  disabled={busy || !renaming.trim() || renaming.trim().toLowerCase() === selected[0]}
                  onClick={() => void review({ from: selected, into: renaming }, `Renaming ${selected[0]}`)}
                >
                  Review rename
                </button>
              </>
            )}
            {selected.length > 1 && (
              <button
                type="button"
                className="k-btn xs"
                disabled={busy}
                onClick={() => void review({ from: selected.slice(1), into: selected[0] }, `Merging into ${selected[0]}`)}
              >
                Merge into {selected[0]}
              </button>
            )}
            <button
              type="button"
              className="k-btn xs"
              disabled={busy}
              onClick={() => void review({ from: selected, into: null }, `Deleting ${selected.length === 1 ? selected[0] : `${selected.length} tags`}`)}
            >
              Delete {selected.length === 1 ? "tag" : "tags"}
            </button>
          </div>
        )}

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
