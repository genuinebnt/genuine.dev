"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  adminChangeLifecycle,
  adminRestoreLifecycle,
  adminDelete,
  adminDocumentViews,
  adminDuplicate,
  adminList,
  adminSaveView,
  adminSavedViews,
  adminListSeries,
  adminLibraryDiscussions,
  adminNewsletterStats,
  failureReason,
  type DiscussionsPanelData,
  type NewsletterStats,
} from "../../../lib/admin/client";
import type { AdminItem, DocumentViews } from "../../../lib/admin/types";
import { fetchHealthBoard, type HealthBoard } from "../../../lib/admin/siteHealth";
import { hasSession } from "../../../lib/auth";
import LoadError from "../LoadError";
import { useAskPublish } from "../../../hooks/useAskPublish";
import { useLoadError } from "../../../hooks/useLoadError";
import { showUndoToast } from "../../../lib/toast";
import { tagCounts } from "../../../lib/admin/editMany";
import { showTrashedToast } from "../../../lib/admin/trash";
import { useShelves } from "../../../hooks/useShelves";
import { selectionDetail, setLookingDetail } from "../../../lib/agent/looking";
import { importLocalSavedViews, SAVED_VIEWS_KEY, validSavedViews, withSavedView, type SavedView } from "../../../lib/savedViews";
import type { DocStatus } from "../../../lib/lifecycle";
import type { SeriesRecord } from "../../../lib/series";
import {
  COLLECTIONS,
  filterRows,
  formatCount,
  seriesMatches,
  inCollection,
  libraryTiles,
  rangeBetween,
  slotLabel,
  sortRows,
  SORT_LABELS,
  trendPercent,
  withViews,
  type Collection,
  type SortKey,
  type StatusFilter,
} from "../../../lib/library";
import { clampPage, paginateSlice } from "../../../lib/pagination";
import BulkEdit from "./BulkEdit";
import LibraryRail from "./LibraryRail";
import LibraryTable from "./LibraryTable";
import LibraryKanban from "./LibraryKanban";
import LibraryAside from "./LibraryAside";
import InsightStrip from "./InsightStrip";
import LibrarySuggestion from "./LibrarySuggestion";
import { LibraryChips, LibrarySearch, PhoneRows, WeekCard } from "./LibraryPhone";
import { useMediaQuery } from "../../../lib/phone";
import { showsCard, useAdminHome, type HomeCard } from "../../../lib/adminHome";

/** Where the page stacks its columns (the reading kit's 900 px): the Collections rail would otherwise be a 60%-tall box that traps scrolling. */
const STACKED_QUERY = "(max-width: 900px)";
import LibraryFirstRun from "./LibraryFirstRun";
import WikiChapters from "./WikiChapters";
import SeriesCollection from "./SeriesCollection";
import SchedulePrompt from "./SchedulePrompt";
import { Select } from "@/components/ui/Select";
import { DateTimeField } from "@/components/ui/DateTimeField";
import PullToRefresh from "@/components/ui/PullToRefresh";
import RefreshButton from "@/components/ui/RefreshButton";
import { Typeahead } from "@/components/ui/Typeahead";
import { usePageContext } from "../../../hooks/usePageContext";
import { holdsImportedWords } from "../../../lib/imported";
import { useSiteChanges } from "../../../hooks/useSiteChanges";

const PAGE_SIZE = 10;

const STATUS_CHIPS: { value: StatusFilter; label: string; color: string }[] = [
  { value: "all", label: "All", color: "var(--fg)" },
  { value: "draft", label: "Draft", color: "var(--warn)" },
  { value: "scheduled", label: "Scheduled", color: "var(--vio)" },
  { value: "published", label: "Live", color: "var(--grn)" },
];

type View = "list" | "board";

const LIFECYCLE_VERB: Record<DocStatus, string> = { draft: "Moved to draft:", scheduled: "Scheduled", published: "Published" };

/**
 * The Library (docs/redesign Library): every document in one place, by collection,
 * as a table or a board by lifecycle state. `/admin` is Everything; each collection
 * has its own route so the header tabs and the rail link to it.
 */
export default function LibraryBoard({ collection }: { collection: Collection }) {
  const askPublish = useAskPublish();
  const router = useRouter();
  const phone = useMediaQuery(STACKED_QUERY);
  const home = useAdminHome();
  const [items, setItems] = useState<AdminItem[] | null>(null);
  const [views, setViews] = useState<DocumentViews | null>(null);
  const [series, setSeries] = useState<SeriesRecord[]>([]);
  const [newsletter, setNewsletter] = useState<NewsletterStats | null>(null);
  const [discussions, setDiscussions] = useState<DiscussionsPanelData | "unreachable" | null>(null);
  const [health, setHealth] = useState<HealthBoard | null>(null);
  const shelves = useShelves();
  const loadShelves = shelves.load;
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [since, setSince] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [view, setView] = useState<View>("list");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [naming, setNaming] = useState(false);
  const [viewName, setViewName] = useState("");
  const [lastClicked, setLastClicked] = useState<string | null>(null);
  const [bulkScheduling, setBulkScheduling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  /** Reads everything again; resolves when the last answer is in, which is what pull to refresh waits for. */
  const load = useCallback(
    () =>
      Promise.all([
        adminList().then(
          (list) => {
            loaded();
            setItems(list);
          },
          failed,
        ),
        adminDocumentViews().then(setViews, () => setViews(null)),
        adminListSeries().then(setSeries, () => setSeries([])),
        adminNewsletterStats().then(setNewsletter, () => setNewsletter(null)),
        adminLibraryDiscussions().then(setDiscussions, () => setDiscussions("unreachable")),
        fetchHealthBoard().then(setHealth, () => setHealth(null)),
        loadShelves(),
      ]),
    [failed, loaded, loadShelves],
  );

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    load();
  }, [load, router]);

  useEffect(() => {
    void loadSavedViews().then(setSavedViews);
  }, []);

  useSiteChanges(["documents", "series", "ideas", "tags"], load);
  useSiteChanges(["views"], () => loadSavedViews().then(setSavedViews));

  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [collection, status, query, since, sort]);

  const now = new Date();
  const rows = useMemo(() => withViews(items ?? [], views), [items, views]);
  const inThis = useMemo(() => inCollection(rows, collection), [rows, collection]);
  const suggestions = useMemo(() => rows.map((row) => ({ value: row.title, detail: row.kind, keywords: [row.slug] })), [rows]);
  const visible = useMemo(() => sortRows(filterRows(inThis, status, query, since), sort), [inThis, status, query, since, sort]);
  const filters = [status !== "all" && `status ${status}`, query.trim() && `matching “${query.trim()}”`, since && `edited since ${since}`].filter(Boolean).join(", ");
  usePageContext(
    filters && items
      ? {
          id: "library-filter",
          label: `${visible.length} shown · ${filters}`,
          tip: "The filter on this list, and the first of what it shows",
          text: `The Library list is filtered to ${filters} and shows ${visible.length}: ${visible.slice(0, 20).map((row) => `“${row.title}” (slug: ${row.slug}, ${row.status})`).join("; ")}${visible.length > 20 ? "; and more" : ""}.`,
          outside: visible.slice(0, 20).some(holdsImportedWords),
        }
      : null,
  );
  const tagsInUse = useMemo(() => tagCounts(items ?? []).map(({ tag }) => tag), [items]);
  const pageRows = paginateSlice(visible, clampPage(page, visible.length, PAGE_SIZE), PAGE_SIZE);
  const bookTitles = useMemo(
    () => new Map(rows.filter((r) => r.kind === "wiki").map((r) => [r.slug, r.title])),
    [rows],
  );

  /** Runs a change, reloads, and keeps the server's refusal on screen. */
  async function act(change: () => Promise<unknown>) {
    try {
      await change();
      setError(null);
    } catch (e) {
      setError(failureReason(e, "That didn't work. Try again."));
    }
    load();
  }

  /** Applies a lifecycle change and offers Undo, which puts each document back to the state it had. Going live asks first. */
  const changeLifecycle = async (slugs: string[], next: DocStatus, at: string | null = null) => {
    // What is live already stays as it is: publishing it again would only move its date.
    const before = (items ?? []).filter((item) => slugs.includes(item.slug) && !(next === "published" && item.status === "published"));
    if (before.length === 0) return;
    const answer = next === "published" ? await askPublish(before) : { email: true };
    if (!answer) return;
    await act(async () => {
      for (const { slug } of before) await adminChangeLifecycle(slug, next, at, answer);
      const what = before.length === 1 ? `"${before[0].title}"` : `${before.length} documents`;
      showUndoToast(`${LIFECYCLE_VERB[next]} ${what}`, async () => {
        for (const item of before) await adminRestoreLifecycle(item);
        load();
      });
    });
  };

  /** Moves documents to the Trash, where they wait 30 days; Undo puts them back as they were. */
  async function remove(slugs: string[]) {
    const one = items?.find((item) => item.slug === slugs[0]);
    const what = slugs.length === 1 ? `“${one?.title ?? slugs[0]}”` : `${slugs.length} documents`;
    const entries: (string | null)[] = [];
    await act(async () => {
      try {
        for (const slug of slugs) entries.push(await adminDelete(slug));
      } finally {
        if (entries.length > 0) showTrashedToast(entries.length === slugs.length ? what : `${entries.length} of ${slugs.length} documents`, entries, load);
      }
    });
    setSelected(new Set());
  }

  async function duplicate(slug: string) {
    try {
      const { slug: copy } = await adminDuplicate(slug);
      router.push(`/admin/edit/${copy}`);
    } catch (e) {
      setError(failureReason(e, "Couldn't duplicate it."));
    }
  }

  const handlersOf = (slug: string) => ({
    onLifecycle: (next: DocStatus, at?: string | null) => void changeLifecycle([slug], next, at ?? null),
    onDelete: () => void remove([slug]),
    onDuplicate: () => void duplicate(slug),
  });

  function saveView() {
    const name = viewName.trim();
    if (!name) return;
    const view = { name, status, query, sort };
    const previous = savedViews;
    setSavedViews(withSavedView(savedViews, view));
    setNaming(false);
    setViewName("");
    adminSaveView(view).catch((e) => {
      setSavedViews(previous);
      setError(failureReason(e, "Couldn't save that view. Try again."));
    });
  }

  function applyView(view: SavedView) {
    setStatus(view.status);
    setQuery(view.query);
    setSort(view.sort);
  }

  /** Shift-click selects everything between the last clicked row and this one, like a file list. */
  // The assistant's "Looking at" chip names what is selected here, and forgets it when the selection goes or the page does.
  useEffect(() => {
    const titles = new Map(rows.map((row) => [row.slug, row.title]));
    setLookingDetail(selectionDetail([...selected].flatMap((slug) => titles.get(slug) ?? [])));
    return () => setLookingDetail("");
  }, [selected, rows]);

  function toggle(slug: string, extend = false) {
    const anchor = lastClicked;
    setLastClicked(slug);
    setSelected((prev) => {
      const next = new Set(prev);
      if (extend && anchor) {
        for (const between of rangeBetween(pageRows.map((row) => row.slug), anchor, slug)) next.add(between);
      } else if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  if (items === null && loadError) {
    return (
      <div className="ly-page">
        <LoadError title="The library could not be loaded" reason={loadError} onRetry={() => void load()} />
      </div>
    );
  }
  if (items === null) return <div className="ly-page" aria-busy="true" />;
  if (items.length === 0) return <LibraryFirstRun />;

  const tiles = libraryTiles(items, now);
  const trend = views ? trendPercent(views.views_30d, views.views_previous_30d) : null;
  const selection = [...selected];
  const first = visible.length === 0 ? 0 : (clampPage(page, visible.length, PAGE_SIZE) - 1) * PAGE_SIZE + 1;
  const last = Math.min(visible.length, first + PAGE_SIZE - 1);
  const def = COLLECTIONS[collection];
  const device = phone ? "phone" : "desktop";
  const narrowed = status !== "all" || query.trim() !== "" || since !== "";
  const shows = (card: HomeCard) => showsCard(home, device, card);

  if (phone) {
    return (
      <PullToRefresh onRefresh={load}>
      <div className="ly-page lb-phone">
        {shows("insights") && <InsightStrip folded />}
        <LibraryChips rows={inThis} status={status} shelves={shelves} onStatus={setStatus} />
        <LibrarySearch query={query} onQuery={setQuery} since={since} onSince={setSince} suggestions={suggestions} />
        {/* What was asked for comes first: nothing stands between the search field and what it found. */}
        {shows("week") && collection === "everything" && !narrowed && <WeekCard rows={rows} now={now} />}
        {error && <p className="lb-err" role="alert">{error}</p>}
        {collection === "wiki" ? (
          <WikiChapters rows={visible} onError={setError} onSaved={load} />
        ) : collection === "series" ? (
          <SeriesCollection
            series={series}
            posts={inCollection(rows, "posts")}
            shown={(group) => seriesMatches(group.series.name, group.parts, status, query, since)}
            onError={setError}
            onSaved={load}
          />
        ) : (
          <>
            <PhoneRows rows={pageRows} bookTitles={bookTitles} now={now} handlersOf={handlersOf} />
            <Pager
              first={first}
              last={last}
              total={visible.length}
              page={clampPage(page, visible.length, PAGE_SIZE)}
              pages={Math.max(1, Math.ceil(visible.length / PAGE_SIZE))}
              onPage={setPage}
            />
          </>
        )}
        {shows("suggestion") && !narrowed && <LibrarySuggestion />}
      </div>
      </PullToRefresh>
    );
  }

  return (
    <PullToRefresh onRefresh={load}>
    <div className="ly-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <span>Admin</span>
            <i>/</i>
            <span>{collection === "everything" ? "Library" : def.label}</span>
          </div>
          <h1 className="ly-h1">
            The <em className="rgb">library.</em>
          </h1>
        </div>
        {shows("numbers") && <div className="ly-tiles">
          <div className="ly-tl">
            <em>Published</em>
            <strong>{tiles.published}</strong>
            <small>+{tiles.publishedThisMonth} this month</small>
          </div>
          <div className="ly-tl hot" style={{ "--c": "var(--warn)" } as CSSProperties}>
            <em>Drafts</em>
            <strong>{tiles.drafts}</strong>
            <small>{tiles.staleDrafts} stale</small>
          </div>
          <div className="ly-tl hot" style={{ "--c": "var(--vio)" } as CSSProperties}>
            <em>Scheduled</em>
            <strong>{tiles.scheduled}</strong>
            <small>
              {tiles.nextScheduledAt ? (
                <>
                  <span className="ly-dotp" />
                  next {slotLabel(tiles.nextScheduledAt, now)}
                </>
              ) : (
                "nothing queued"
              )}
            </small>
          </div>
          <div className="ly-tl">
            <em>Views · 30d</em>
            <strong>{views ? formatCount(views.views_30d) : "–"}</strong>
            <small>
              {trend === null ? (
                "no earlier month"
              ) : (
                <span className={`k-dl ${trend >= 0 ? "up" : "dn"}`}>
                  {trend >= 0 ? "▲" : "▼"} {Math.abs(trend)}%
                </span>
              )}
            </small>
          </div>
        </div>}
      </div>

      {shows("insights") && <InsightStrip />}
      <div className="ly-lay">
        <LibraryRail rows={rows} series={series} shelves={shelves} collection={collection} />

        <div className="ly-cp" data-panel-main>
          {shows("suggestion") && <LibrarySuggestion />}
          <div className="k-kbar lb-bar">
            <div className="lb-bar-row">
            <label className="k-srch" style={{ minWidth: 200 }}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5 14 14" />
              </svg>
              <Typeahead
                value={query}
                onChange={setQuery}
                items={suggestions}
                recentScope="library"
                placeholder="Title, slug, topic or tag…"
                aria-label="Search the library"
              />
            </label>
            <div className="k-chips" style={{ flexWrap: "nowrap" }}>
              {STATUS_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  className={`k-chip sm${status === chip.value ? " on" : ""}`}
                  style={{ "--c": chip.color } as CSSProperties}
                  aria-pressed={status === chip.value}
                  onClick={() => setStatus(chip.value)}
                >
                  {chip.value !== "all" && <span className="dot" />}
                  {chip.label}
                </button>
              ))}
            </div>
            </div>
            <div className="lb-bar-row">
            <DateTimeField compact dateOnly clearable className="lb-since" label="Changed since" ariaLabel="Changed since" example="10 dec" looking="back" value={since} onChange={setSince} />
            <div className="lb-bar-end">
              <RefreshButton onRefresh={load} />
              <Select
                className="lb-sort"
                ariaLabel="Sort by"
                value={sort}
                onChange={(key) => setSort(key as SortKey)}
                options={(Object.keys(SORT_LABELS) as SortKey[]).map((key) => ({ value: key, label: SORT_LABELS[key] }))}
              />
              <div className="k-seg">
                {(["list", "board"] as View[]).map((v) => (
                  <button key={v} type="button" className={view === v ? "on" : ""} onClick={() => setView(v)}>
                    {v === "list" ? "List" : "Board"}
                  </button>
                ))}
              </div>
            </div>
            </div>
          </div>

          <div className="lt-views" style={{ marginTop: 10 }}>
            <span className="k-cap">Saved views</span>
            {savedViews.map((saved) => (
              <button
                key={saved.name}
                type="button"
                className={`k-chip sm${saved.status === status && saved.query === query && saved.sort === sort ? " on" : ""}`}
                onClick={() => applyView(saved)}
              >
                {saved.name}
              </button>
            ))}
            {naming ? (
              <form
                className="lt-views-name"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveView();
                }}
              >
                <input {...fieldProps("text")} autoFocus value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="Name this view" aria-label="View name" maxLength={24} />
                <button className="k-btn xs" type="submit">Save</button>
              </form>
            ) : (
              <button className="k-btn ghost xs" type="button" onClick={() => setNaming(true)}>
                + Save this view
              </button>
            )}
          </div>

          {error && <p className="lb-err" role="alert">{error}</p>}

          {selection.length > 0 && view === "list" && (
            <div className="k-bulk lb-row">
              <b>{selection.length} selected</b>
              <span className="k-vr" />
              <button className="k-btn xs" type="button" onClick={() => setBulkScheduling(true)}>
                Schedule
              </button>
              <button className="k-btn xs" type="button" onClick={() => void changeLifecycle(selection, "published")}>
                Publish
              </button>
              <button className="k-btn xs" type="button" onClick={() => void changeLifecycle(selection, "draft")}>
                Move to draft
              </button>
              <span className="k-vr" />
              <BulkEdit items={items.filter((item) => selected.has(item.slug))} series={series} known={tagsInUse} onDone={load} />
              <span className="end">
                <button className="k-btn xs bad" type="button" onClick={() => void remove(selection)}>
                  Delete
                </button>
                <button className="k-btn ghost xs" type="button" onClick={() => setSelected(new Set())}>
                  Clear
                </button>
              </span>
              {bulkScheduling && (
                <SchedulePrompt
                  label={`Schedule ${selection.length}`}
                  initial={null}
                  onCancel={() => setBulkScheduling(false)}
                  onSchedule={(at) => {
                    setBulkScheduling(false);
                    void changeLifecycle(selection, "scheduled", at);
                  }}
                />
              )}
            </div>
          )}

          {view === "board" ? (
            <LibraryKanban
              rows={visible}
              now={now}
              onMove={(slug, next, at) => void changeLifecycle([slug], next, at)}
              onShowList={(next) => {
                setStatus(next);
                setView("list");
              }}
            />
          ) : collection === "wiki" ? (
            <WikiChapters rows={visible} onError={setError} onSaved={load} />
          ) : collection === "series" ? (
            <SeriesCollection
              series={series}
              posts={inCollection(rows, "posts")}
              shown={(group) => seriesMatches(group.series.name, group.parts, status, query, since)}
              onError={setError}
              onSaved={load}
            />
          ) : (
            <LibraryTable
              rows={pageRows}
              now={now}
              bookTitles={bookTitles}
              selected={selected}
              onToggle={toggle}
              onLifecycle={(slug, next, at) => void changeLifecycle([slug], next, at)}
              onDelete={(slug) => void remove([slug])}
              onDuplicate={(slug) => void duplicate(slug)}
            />
          )}

          {view === "list" && collection !== "wiki" && collection !== "series" && (
            <Pager
              first={first}
              last={last}
              total={visible.length}
              page={clampPage(page, visible.length, PAGE_SIZE)}
              pages={Math.max(1, Math.ceil(visible.length / PAGE_SIZE))}
              onPage={setPage}
            />
          )}
        </div>

        <LibraryAside rows={items} newsletter={newsletter} health={health} discussions={discussions} now={now} onShowStatus={setStatus} />
      </div>
    </div>
    </PullToRefresh>
  );
}

/**
 * The owner's saved views from the server. Views an earlier version kept in this browser are moved over
 * first, and the local copy is dropped only once the server has them all.
 */
async function loadSavedViews(): Promise<SavedView[]> {
  try {
    const local = localStorage.getItem(SAVED_VIEWS_KEY);
    if (local && (await importLocalSavedViews(local, adminSaveView))) localStorage.removeItem(SAVED_VIEWS_KEY);
  } catch {
    // Storage can be blocked: there is then nothing to move.
  }
  try {
    return validSavedViews(await adminSavedViews());
  } catch {
    return [];
  }
}

function Pager({
  first,
  last,
  total,
  page,
  pages,
  onPage,
}: {
  first: number;
  last: number;
  total: number;
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  const shown = pageWindow(page, pages);
  return (
    <div className="lb-foot">
      <span className="k-cap">
        {total === 0 ? "Nothing matches" : `${first}–${last} of ${total}`}
      </span>
      <nav className="k-pg" aria-label="Pages">
        <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          ←
        </button>
        {shown.map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`}>…</span>
          ) : (
            <button key={n} type="button" className={n === page ? "on" : ""} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>
              {n}
            </button>
          ),
        )}
        <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          →
        </button>
      </nav>
    </div>
  );
}

/** First, last, and the pages around the current one; `null` is a gap. */
function pageWindow(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

