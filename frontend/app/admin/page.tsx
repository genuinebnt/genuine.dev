"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminDelete, adminList, adminSetFeatured, adminSetStatus, getToken, type AdminItem } from "../../lib/auth";
import {
  adminRowAccent,
  adminRowDateDisplay,
  adminRowTags,
  adminRowTopic,
  adminTagsInUse,
  applyAdminSearch,
  applyTagFilter,
  effectiveStatus,
  filterAdminRows,
  filterFromSearchParams,
  statusBadgeClass,
  summarizeAdminStats,
  type AdminFilter,
} from "../../lib/adminDocs";
import { topicColor } from "../../lib/topic";
import {
  ADMIN_PAGE_SIZE,
  clampPage,
  paginateSlice,
  parsePageParam,
  writePageQuery,
} from "../../lib/pagination";
import AdminLogout from "../../components/AdminLogout";
import AdminFilterPanel from "../../components/admin/AdminFilterPanel";
import { AdminGridCard } from "../../components/AdminGridCard";
import UiCheckbox from "../../components/ui/UiCheckbox";
import Pagination from "../../components/ui/Pagination";
import { ViewToggle } from "../../components/ui/ViewToggle";
import { publicDocPath } from "../../lib/cmsPages";
import { PageHeader } from "../../components/ui/PageHeader";
import { WideSearch } from "../../components/ui/WideSearch";
import { readViewMode, writeViewMode, type ViewMode } from "../../lib/viewMode";

/** Where you can go from the content list — a navigation row, not page actions. */
const ADMIN_SECTIONS: { href: string; label: string }[] = [
  { href: "/admin", label: "Content" },
  { href: "/admin/series", label: "Series" },
  { href: "/admin/comments", label: "Comments" },
  { href: "/admin/settings", label: "Settings" },
];

export default function Admin() {
  const router = useRouter();
  const [rows, setRows] = useState<AdminItem[] | null>(null);
  const [activeFilter, setActiveFilter] = useState<AdminFilter>("all");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Off by default: a checkbox in every row makes the list look like a form to
  // process rather than content to read, and bulk actions are the rarer job.
  const [selectMode, setSelectMode] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const skipFilterReset = useRef(true);

  useEffect(() => {
    setViewMode(readViewMode("admin"));
    const onUpdate = () => setViewMode(readViewMode("admin"));
    window.addEventListener("view-mode-updated", onUpdate);
    return () => window.removeEventListener("view-mode-updated", onUpdate);
  }, []);

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    writeViewMode("admin", mode);
    if (mode === "grid") {
      setSelected(new Set());
      setSelectMode(false);
    }
  }

  function load() {
    adminList().then(setRows).catch(() => router.push("/admin/login"));
  }

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = filterFromSearchParams(params);
    if (fromUrl) setActiveFilter(fromUrl);
    const topic = params.get("topic");
    const tag = params.get("tag");
    if (tag) setActiveTag(tag);
    else if (topic) setActiveTag(topic);
    setPage(parsePageParam(params.get("page")));
  }, []);

  useEffect(() => {
    if (skipFilterReset.current) {
      skipFilterReset.current = false;
      return;
    }
    setPage(1);
    setSelected(new Set());
    writePageQuery(1);
  }, [activeFilter, activeTag, search]);

  async function del(slug: string) {
    if (!confirm(`Delete "${slug}"? This cannot be undone.`)) return;
    try {
      await adminDelete(slug);
      load();
    } catch {
      router.push("/admin/login");
    }
  }

  async function setStatus(slug: string, status: string) {
    try {
      await adminSetStatus(slug, status);
      load();
    } catch {
      router.push("/admin/login");
    }
  }

  async function toggleFeatured(slug: string, featured: boolean) {
    try {
      await adminSetFeatured(slug, featured);
      load();
    } catch {
      router.push("/admin/login");
    }
  }

  const filtered = useMemo(() => {
    if (!rows) return [];
    let list = filterAdminRows(rows, activeFilter);
    list = applyTagFilter(list, activeTag);
    return applyAdminSearch(list, search);
  }, [rows, activeFilter, activeTag, search]);

  const pageRows = useMemo(
    () => paginateSlice(filtered, page, ADMIN_PAGE_SIZE),
    [filtered, page],
  );

  useEffect(() => {
    setPage((current) => clampPage(current, filtered.length, ADMIN_PAGE_SIZE));
  }, [filtered.length]);

  function goToPage(next: number) {
    const clamped = clampPage(next, filtered.length, ADMIN_PAGE_SIZE);
    setPage(clamped);
    writePageQuery(clamped);
    setSelected(new Set());
  }

  const stats = useMemo(
    () => (rows ? summarizeAdminStats(rows) : { total: 0, published: 0, drafts: 0, scheduled: 0, projects: 0, pages: 0 }),
    [rows],
  );

  const tagsInUse = useMemo(() => (rows ? adminTagsInUse(rows) : []), [rows]);

  const selectableOnPage = pageRows;

  function toggleSelect(slug: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === selectableOnPage.length && selectableOnPage.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(selectableOnPage.map((r) => r.slug)));
    }
  }

  async function bulkSetStatus(status: string) {
    for (const slug of selected) {
      try {
        await adminSetStatus(slug, status);
      } catch {
        /* continue */
      }
    }
    setSelected(new Set());
    load();
  }

  async function bulkDelete() {
    if (!confirm(`Delete ${selected.size} item(s)?`)) return;
    for (const slug of selected) {
      try {
        await adminDelete(slug);
      } catch {
        /* continue */
      }
    }
    setSelected(new Set());
    load();
  }

  const contentList = (
    <>
      <div className="pc-header">
        <span className="pc-count">
          <span>{filtered.length}</span> {filtered.length === 1 ? "item" : "items"}
        </span>
        <span className="pc-sp" />
        <ViewToggle mode={viewMode} onChange={changeViewMode} />
      </div>

      {viewMode === "list" && selectMode && selected.size > 0 && (
        <div className="admin-bulk-bar">
          <span className="admin-bulk-count">{selected.size} selected</span>
          <span className="admin-bulk-sep" aria-hidden />
          <button type="button" className="ts-btn" onClick={() => void bulkSetStatus("published")}>
            Publish
          </button>
          <button type="button" className="ts-btn" onClick={() => void bulkSetStatus("draft")}>
            Unpublish
          </button>
          <button type="button" className="ts-btn" onClick={() => void bulkDelete()}>
            Delete
          </button>
          <span className="pc-sp" />
          <button
            type="button"
            className="ts-btn ts-ghost-inline"
            onClick={() => {
              setSelected(new Set());
              setSelectMode(false);
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {viewMode === "grid" ? (
        <div className="post-list post-list--grid">
          <div className="feat-grid">
            {pageRows.map((r) => (
              <AdminGridCard key={r.slug} row={r} />
            ))}
          </div>
        </div>
      ) : (
      <div className="table-scroll">
        <table className="post-table">
          <thead>
            <tr>
              {selectMode && (
                <th className="post-table-check">
                  <UiCheckbox
                    checked={selectableOnPage.length > 0 && selected.size === selectableOnPage.length}
                    onChange={() => toggleSelectAll()}
                    aria-label="Select all on page"
                  />
                </th>
              )}
              <th>title / tags</th>
              <th>topic</th>
              <th>kind</th>
              <th>status</th>
              <th>date</th>
              <th style={{ textAlign: "right" }}>actions</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => {
              const topic = adminRowTopic(r);
              const tags = adminRowTags(r);
              const displayStatus = effectiveStatus(r);
              const date = adminRowDateDisplay(r);
              const accent = adminRowAccent(r);
              const live = publicDocPath(r);
              const openRow = () => router.push(`/admin/edit/${r.slug}`);
              return (
                <tr
                  key={r.slug}
                  className={`admin-content-row${selected.has(r.slug) ? " row-selected" : ""}`}
                  onClick={openRow}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      openRow();
                    }
                  }}
                  tabIndex={0}
                  role="link"
                  aria-label={`Edit ${r.title}`}
                >
                  {selectMode && (
                    <td className="post-table-check" onClick={(e) => e.stopPropagation()}>
                      <UiCheckbox
                        checked={selected.has(r.slug)}
                        onChange={() => toggleSelect(r.slug)}
                        aria-label={`Select ${r.slug}`}
                      />
                    </td>
                  )}
                  <td className="pt-cell">
                    <span
                      className={`admin-row-bar topic-bar${accent.cssClass ? ` ${accent.cssClass}` : ""}`}
                      style={!accent.cssClass && accent.color ? { background: accent.color } : undefined}
                      aria-hidden
                    />
                    <div className="pt-cell-inner">
                      <div className="pt-title">{r.title}</div>
                      <div className="pt-slug">{r.slug}</div>
                      {tags.length > 0 && (
                        <div className="pt-tags">
                          {tags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              className={`pt-tag clickable${activeTag === t ? " active" : ""}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTag(activeTag === t ? null : t);
                              }}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    {topic ? (
                      <span className="admin-topic" style={{ color: topicColor(topic) }}>
                        {topic}
                      </span>
                    ) : (
                      <span className="admin-topic empty">—</span>
                    )}
                  </td>
                  <td>
                    <span className="admin-kind">{r.kind}</span>
                  </td>
                  <td>
                    <span className={`status-badge ${statusBadgeClass(displayStatus)}`}>{displayStatus}</span>
                  </td>
                  <td>
                    <span className={`admin-date ${date.tone}`}>{date.label}</span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions">
                      <Link className="ra" href={`/admin/edit/${r.slug}`}>
                        edit
                      </Link>
                      {r.kind === "project" && (
                        <button
                          className={`ra${r.metadata?.featured === true ? " ra-featured-on" : ""}`}
                          type="button"
                          title="Show on homepage's selected-projects section"
                          onClick={() => void toggleFeatured(r.slug, r.metadata?.featured !== true)}
                        >
                          {r.metadata?.featured === true ? "★ featured" : "☆ feature"}
                        </button>
                      )}
                      {live &&
                        (displayStatus === "draft" || displayStatus === "scheduled" ? (
                          <Link className="ra" href={live} target="_blank">
                            preview
                          </Link>
                        ) : (
                          <Link className="ra" href={live} target="_blank">
                            view
                          </Link>
                        ))}
                      {displayStatus === "published" && (
                        <button className="ra" type="button" onClick={() => setStatus(r.slug, "draft")}>
                          unpublish
                        </button>
                      )}
                      {displayStatus === "scheduled" && (
                        <button className="ra" type="button" onClick={() => setStatus(r.slug, "draft")}>
                          unschedule
                        </button>
                      )}
                      <button className="ra del" type="button" onClick={() => del(r.slug)}>
                        delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      <Pagination
        page={page}
        totalItems={filtered.length}
        pageSize={ADMIN_PAGE_SIZE}
        onPageChange={goToPage}
      />

      {filtered.length === 0 && (
        <p className="muted" style={{ padding: "16px 0", fontFamily: "var(--mono)", fontSize: "12px" }}>
          No items match the filter.
        </p>
      )}
    </>
  );

  return (
    <div className="admin-page">
      {/* The toolbar carries only what acts on this page. Where you *go* from
          here is a navigation row below, not five buttons competing with the
          one action that creates something. */}
      <PageHeader
        eyebrow="Admin"
        title="Content"
        action={
          <div className="admin-toolbar">
            <button
              type="button"
              className={`btn btn-select${selectMode ? " on" : ""}`}
              aria-pressed={selectMode}
              onClick={() => {
                setSelectMode((on) => !on);
                setSelected(new Set());
              }}
            >
              ☑ Select
            </button>
            <Link className="btn btn-primary" href="/admin/new">
              + New
            </Link>
            <AdminLogout />
          </div>
        }
      />

      <WideSearch
        value={search}
        onChange={setSearch}
        placeholder="search content, tags, slugs…"
        label="Search content"
      />

      <nav className="admin-filter-row admin-sections" aria-label="Admin sections">
        {ADMIN_SECTIONS.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className={`chip clickable${section.href === "/admin" ? " active" : ""}`}
          >
            {section.label}
          </Link>
        ))}
      </nav>

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <AdminFilterPanel
            stats={stats}
            activeFilter={activeFilter}
            activeTag={activeTag}
            tagsInUse={tagsInUse}
            onFilterChange={setActiveFilter}
            onTagChange={setActiveTag}
          />
          {contentList}
        </>
      )}
    </div>
  );
}
