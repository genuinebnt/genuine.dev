"use client";

import { useMemo, useState, type ReactNode } from "react";
import LoadError from "../LoadError";
import EmptyState from "../../ui/EmptyState";
import { Select } from "../../ui/Select";
import { Typeahead } from "../../ui/Typeahead";
import { filterAndSort, type ListSort } from "../../../lib/admin/settingsList";
import { usePageList } from "@/lib/actions/lists";

export type { ListSort };

/**
 * The one list in Settings (board 27, M221): a filter, a sort, optional bar actions, rows the page draws with
 * `SettingsRow`, a skeleton while loading and the shared empty state. Tags, Redirects, Topics and the audit log
 * all use it instead of their own rows and empty lines.
 */
export default function SettingsList<T>({
  items,
  rowKey,
  haystack,
  noun,
  sorts,
  actions,
  empty,
  failed,
  onRetry,
  children,
}: {
  /** `null` while loading. */
  items: T[] | null;
  rowKey: (item: T) => string;
  /** The text the filter looks in. */
  haystack: (item: T) => string;
  /** What the rows are, plural: "tags", "redirects". */
  noun: string;
  sorts?: ListSort<T>[];
  /** Sits right of the filter, for what applies to the selection ("Merge 2"). */
  actions?: ReactNode;
  empty: { title: string; text: string; action?: ReactNode };
  /** Why the rows could not be read; said in their place, so a failure never reads as "nothing here". */
  failed?: string | null;
  onRetry?: () => void;
  children: (item: T) => ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [sortId, setSortId] = useState(sorts?.[0]?.id ?? "");
  const sort = sorts?.find((candidate) => candidate.id === sortId);
  const shown = useMemo(() => (items ? filterAndSort(items, query, haystack, sort?.compare) : null), [items, query, haystack, sort]);

  // Typing finishes a name; capped so a long audit log does not hand the browser thousands of suggestions.
  const suggestions = useMemo(() => (items ?? []).slice(0, 200).map((item) => ({ value: haystack(item) })), [items, haystack]);

  usePageList(
    items &&
      shown && {
        id: noun.replace(/\W+/g, "_"),
        label: noun,
        filters: [
          { id: "search", label: `Filter ${noun}`, value: query, cleared: "", set: setQuery },
          ...(sorts && sorts.length > 1 ? [{ id: "sort", label: `Sort ${noun}`, value: sortId, cleared: sorts[0].id, choices: sorts.map(({ id, label }) => ({ value: id, label })), set: setSortId }] : []),
        ],
        rows: shown.map((item) => ({ id: rowKey(item), title: haystack(item) })),
        total: shown.length,
      },
  );

  if (!items && failed) return <LoadError title={`The ${noun} could not be loaded`} reason={failed} onRetry={() => onRetry?.()} />;
  if (!items || !shown) {
    return (
      <div className="set-list" aria-busy="true" aria-label={`Loading ${noun}`}>
        {[0, 1, 2].map((row) => (
          <div key={row} className="set-li skel" aria-hidden="true" />
        ))}
      </div>
    );
  }
  if (items.length === 0) return <EmptyState {...empty} />;

  return (
    <div className="set-list">
      <div className="set-list-bar">
        <Typeahead
          className="set-list-filter"
          placeholder={`Filter ${noun}`}
          aria-label={`Filter ${noun}`}
          value={query}
          onChange={setQuery}
          items={suggestions}
          limit={6}
        />
        {sorts && sorts.length > 1 && (
          <Select className="set-list-sort" ariaLabel={`Sort ${noun}`} value={sortId} onChange={setSortId} options={sorts.map(({ id, label }) => ({ value: id, label }))} />
        )}
        {actions}
      </div>
      {shown.length === 0 ? (
        <EmptyState
          title={`No ${noun} match`}
          text={`Nothing in ${noun} contains “${query.trim()}”.`}
          action={
            <button type="button" className="set-btn" onClick={() => setQuery("")}>
              Clear filter
            </button>
          }
        />
      ) : (
        shown.map((item) => <div key={rowKey(item)}>{children(item)}</div>)
      )}
    </div>
  );
}

/** One row of a settings list: what it is on the left, its facts and actions on the right. */
export function SettingsRow({ selected = false, className = "", children, meta }: { selected?: boolean; className?: string; children: ReactNode; meta?: ReactNode }) {
  return (
    <div className={`set-li${selected ? " sel" : ""}${className ? ` ${className}` : ""}`}>
      {children}
      {meta && <span className="r">{meta}</span>}
    </div>
  );
}
