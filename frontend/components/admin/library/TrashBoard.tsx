"use client";

import { usePageList } from "@/lib/actions/lists";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useLoadError } from "../../../hooks/useLoadError";
import { adminList, adminListSeries, failureReason } from "../../../lib/admin/client";
import { listMedia, type MediaAsset } from "../../../lib/admin/media";
import {
  adminEmptyTrash,
  adminEraseTrashed,
  adminRestoreTrashed,
  adminTrash,
  comesBackWith,
  daysLeft,
  filterOf,
  isAlmostGone,
  trashCounts,
  trashPlace,
  trashTitle,
  type Trash,
  type TrashedItem,
  type TrashFilter,
} from "../../../lib/admin/trash";
import { hasSession } from "../../../lib/auth";
import { relativeTime, withViews, type LibraryRow } from "../../../lib/library";
import { useMediaQuery } from "../../../lib/phone";
import type { SeriesRecord } from "../../../lib/series";
import { showToast } from "../../../lib/toast";
import { useConfirm } from "../../ui/ConfirmDialog";
import EmptyState from "../../ui/EmptyState";
import LoadError from "../LoadError";
import Segmented from "../../ui/Segmented";
import FillBar from "../../ui/FillBar";
import LibraryRail from "./LibraryRail";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { RowsWaiting } from "../../ui/Skeleton";

const COLUMNS = { "--cols": "70px minmax(0,1fr) minmax(0,.9fr) 90px 130px 178px" } as CSSProperties;

/** Where the rail would sit on top of the list: the Library's chips are the way around there. */
const STACKED_QUERY = "(max-width: 900px)";

const FILTERS: { value: TrashFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "documents", label: "Documents" },
  { value: "comments", label: "Comments" },
  { value: "images", label: "Images" },
];

/** Library → Trash (docs/redesign `AdminTools`, section 2): what was deleted in the last 30 days, to put back or erase. */
export default function TrashBoard() {
  const confirm = useConfirm();
  const router = useRouter();
  const phone = useMediaQuery(STACKED_QUERY);
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [series, setSeries] = useState<SeriesRecord[] | null>(null);
  const [trash, setTrash] = useState<Trash | null>(null);
  const [filter, setFilter] = useState<TrashFilter>("all");
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<MediaAsset[] | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      Promise.all([
        adminTrash().then((found) => {
          loaded();
          setTrash(found);
        }, failed),
        // The rail's counts; without them the Trash still works.
        adminList().then((items) => setRows(withViews(items, null)), () => {}),
        adminListSeries().then(setSeries, () => {}),
        listMedia().then(setImages, () => {}),
      ]),
    [failed, loaded],
  );
  useSiteChanges(["documents", "series", "media"], load);
  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    void load();
  }, [load, router]);

  const change = async (failure: string, run: () => Promise<void>) => {
    setBusy(true);
    try {
      await run();
    } catch (error) {
      showToast({ tone: "error", text: failure, detail: failureReason(error, "Try again.") });
    } finally {
      await load();
      setBusy(false);
    }
  };

  const restore = (item: TrashedItem) =>
    change("Not restored", async () => {
      const { slug, note } = await adminRestoreTrashed(item.id);
      showToast({
        text: `Restored ${trashTitle(item)}`,
        detail: [slug && "It is a draft now", note].filter(Boolean).join("; ") || undefined,
        action: slug ? { label: "Open", run: () => router.push(`/admin/edit/${slug}`) } : undefined,
      });
    });

  const erase = async (item: TrashedItem) => {
    const together = item.comes_back_with ? ` ${item.comes_back_with} go with it.` : "";
    const yes = await confirm({
      title: `Erase ${trashTitle(item)} for good?`,
      body: `This can't be undone.${together}`,
      confirmLabel: "Delete now",
      cancelLabel: "Keep",
      danger: true,
    });
    if (yes) await change("Not erased", async () => void (await adminEraseTrashed(item.id)));
  };

  const empty = async (count: number) => {
    const yes = await confirm({
      title: "Empty the Trash?",
      body: `${count === 1 ? "The one thing in it is" : `All ${count} things in it are`} erased for good, with their versions and comments. This can't be undone.`,
      confirmLabel: "Empty the Trash",
      cancelLabel: "Keep",
      danger: true,
    });
    if (yes) await change("The Trash was not emptied", async () => void (await adminEmptyTrash()));
  };

  const items = trash?.items ?? [];
  const counts = trashCounts(items);
  const shown = items.filter((item) => filter === "all" || filterOf(item) === filter);
  usePageList(
    trash && {
      id: "trash",
      label: "things in the Trash",
      filters: [{ id: "kind", label: "Show", value: filter, cleared: "all", choices: FILTERS, set: (value) => setFilter(value as TrashFilter) }],
      rows: shown.map((item) => ({ id: item.id, title: trashTitle(item) })),
      total: shown.length,
    },
  );
  const now = new Date();
  const emptyButton = (
    <button type="button" className="k-btn xs bad" disabled={busy} onClick={() => void empty(items.length)}>
      Empty the Trash…
    </button>
  );
  return (
    <div className="ly-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <span>Admin</span>
            <i>/</i>
            <span>Trash</span>
          </div>
          <h1 className="ly-h1">
            The <em className="rgb">library.</em>
          </h1>
        </div>
      </div>
      <div className="ly-lay two">
        {!phone && <LibraryRail rows={rows} series={series} shelves={{ trash: trash?.items ?? null, images }} collection="trash" />}
        <div className="ly-cp" data-panel-main>
          <section className="ly-pn ad-pn" aria-label="Trash">
            <h5 className="ly-pnh">
              <span>Trash</span>
              <span>kept {trash?.keep_days ?? 30} days, then erased</span>
            </h5>
            {trash === null && loadError ? (
              <LoadError title="The Trash could not be loaded" reason={loadError} onRetry={() => void load()} />
            ) : trash === null ? (
              <RowsWaiting of="the Trash" count={5} />
            ) : items.length === 0 ? (
              <EmptyState title="The Trash is empty" query="trash" text="A post, comment or image you delete waits here for 30 days, so you can put it back." />
            ) : (
              <>
                <div className="ad-bar">
                  <Segmented label="Show" value={filter} options={FILTERS.map(({ value, label }) => ({ value, label: `${label} ${counts[value]}` }))} onChange={setFilter} />
                  <span className="sp" />
                  {!phone && emptyButton}
                </div>
                <div className="ad-list" style={COLUMNS}>
                  <div className="ad-row wide h">
                    <span>Kind</span>
                    <span>What</span>
                    <span>Comes back with it</span>
                    <span>Deleted</span>
                    <span>Kept for</span>
                    <span />
                  </div>
                  {shown.map((item) => (
                    <div key={item.id} className="ad-row wide">
                      <span className="n">{item.what}</span>
                      <span>
                        <b className="ad-clamp">{trashTitle(item)}</b>
                        <small>{trashPlace(item)}</small>
                      </span>
                      <span>{comesBackWith(item)}</span>
                      <span className="n">{relativeTime(item.deleted_at, now)}</span>
                      <span className="ad-left">
                        {daysLeft(item.days_left)}
                        <FillBar fraction={item.days_left / trash.keep_days} color={isAlmostGone(item) ? "var(--warn)" : "var(--grn)"} />
                      </span>
                      <span className="r">
                        <button type="button" className="k-btn xs go" disabled={busy} aria-label={`Restore ${trashTitle(item)}`} onClick={() => void restore(item)}>
                          Restore
                        </button>
                        <button type="button" className="k-btn xs" disabled={busy} aria-label={`Delete ${trashTitle(item)} now`} onClick={() => void erase(item)}>
                          Delete now
                        </button>
                      </span>
                    </div>
                  ))}
                  {shown.length === 0 && <p className="k-help">None of these in the Trash.</p>}
                </div>
                {phone && <div className="ad-foot">{emptyButton}</div>}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
