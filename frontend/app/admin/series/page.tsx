"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type AdminItem,
  adminList,
  adminSetSeriesParts,
  getToken,
} from "../../../lib/auth";
import {
  UNASSIGNED,
  buildSeriesContainers,
  moveWithinOrAcross,
  seriesNames as namesOf,
  type SeriesPart,
} from "../../../lib/adminSeries";
import { PageHeader } from "../../../components/ui/PageHeader";
import AdminLogout from "../../../components/AdminLogout";

type Containers = Map<string, SeriesPart[]>;

/** Gap/duplicate diagnostics — same logic the old read-only view used, kept
 *  as a warning even though drag reordering makes both far less likely. */
function seriesIssues(parts: SeriesPart[]): { gaps: number[]; dupes: number[] } {
  const max = parts.reduce((m, p) => Math.max(m, p.part), 0);
  const present = new Set(parts.map((p) => p.part));
  const gaps: number[] = [];
  for (let i = 1; i <= max; i += 1) if (!present.has(i)) gaps.push(i);
  const seen = new Set<number>();
  const dupes: number[] = [];
  parts.forEach((p) => {
    if (seen.has(p.part)) dupes.push(p.part);
    seen.add(p.part);
  });
  return { gaps, dupes };
}

function sameOrder(a: SeriesPart[], b: SeriesPart[]): boolean {
  return a.length === b.length && a.every((p, i) => p.slug === b[i]?.slug);
}

function findContainer(containers: Containers, id: string): string | undefined {
  if (containers.has(id)) return id;
  for (const [containerId, parts] of containers) {
    if (parts.some((p) => p.slug === id)) return containerId;
  }
  return undefined;
}

export default function AdminSeriesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<AdminItem[] | null>(null);
  const [containers, setContainers] = useState<Containers>(new Map());
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragStartContainer, setDragStartContainer] = useState<string | null>(null);
  const [containersBeforeDrag, setContainersBeforeDrag] = useState<Containers | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    adminList()
      .then((r) => {
        setRows(r);
        setContainers(buildSeriesContainers(r));
        setNames(namesOf(r));
      })
      .catch(() => router.push("/admin/login"));
  }, [router]);

  const seriesSlugs = useMemo(
    () =>
      [...containers.keys()]
        .filter((id) => id !== UNASSIGNED)
        .sort((a, b) => (names.get(a) ?? a).localeCompare(names.get(b) ?? b)),
    [containers, names],
  );
  const activePart = useMemo(() => {
    if (!activeId) return null;
    for (const parts of containers.values()) {
      const found = parts.find((p) => p.slug === activeId);
      if (found) return found;
    }
    return null;
  }, [activeId, containers]);

  function onDragStart(event: DragStartEvent) {
    const id = String(event.active.id);
    setActiveId(id);
    setDragStartContainer(findContainer(containers, id) ?? null);
    setContainersBeforeDrag(containers);
    setError(null);
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeSlug = String(active.id);
    const overId = String(over.id);
    const fromId = findContainer(containers, activeSlug);
    const toId = findContainer(containers, overId);
    if (!fromId || !toId) return;

    const toParts = containers.get(toId) ?? [];
    const overIndex = toParts.findIndex((p) => p.slug === overId);
    const toIndex = overIndex === -1 ? toParts.length : overIndex;
    setContainers((prev) => moveWithinOrAcross(prev, activeSlug, fromId, toId, toIndex));
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const activeSlug = String(active.id);
    const startContainer = dragStartContainer;
    const before = containersBeforeDrag;
    setActiveId(null);
    setDragStartContainer(null);
    setContainersBeforeDrag(null);
    if (!over || !startContainer || !before) return;

    const overId = String(over.id);
    const fromId = findContainer(containers, activeSlug);
    const toId = findContainer(containers, overId);
    if (!fromId || !toId) return;

    const toParts = containers.get(toId) ?? [];
    const overIndex = toParts.findIndex((p) => p.slug === overId);
    const toIndex = overIndex === -1 ? toParts.length : overIndex;
    const after = moveWithinOrAcross(containers, activeSlug, fromId, toId, toIndex);
    setContainers(after);

    await commit(startContainer, toId, before, after, activeSlug);
  }

  /** One write per drop: setting the destination's parts also takes the post out
   *  of the series it left, and dropping into Unassigned rewrites the source
   *  without it. Either way the server renumbers every series touched. */
  async function commit(
    startId: string,
    endId: string,
    before: Containers,
    after: Containers,
    movedSlug: string,
  ) {
    const target = endId === UNASSIGNED ? startId : endId;
    if (target === UNASSIGNED) return; // order within Unassigned isn't persisted
    if (startId === endId && sameOrder(before.get(target) ?? [], after.get(target) ?? [])) return;
    try {
      await adminSetSeriesParts(
        target,
        (after.get(target) ?? []).map((p) => p.slug),
      );
      setError(null);
    } catch {
      setContainers(before);
      setError(`Failed to move "${movedSlug}" — nothing was changed.`);
    }
  }

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Admin"
        title={`Series${seriesSlugs.length ? ` · ${seriesSlugs.length}` : ""}`}
        action={
          <div className="admin-toolbar">
            <Link className="btn ghost" href="/admin">
              ← Content
            </Link>
            <AdminLogout />
          </div>
        }
      />

      {error && (
        <div className="series-mod-error">
          {error}
        </div>
      )}

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
        >
          <div className="series-mod-list">
            <SeriesColumn
              id={UNASSIGNED}
              title="Unassigned"
              parts={containers.get(UNASSIGNED) ?? []}
            />
            {seriesSlugs.length === 0 && (containers.get(UNASSIGNED) ?? []).length === 0 && (
              <p className="muted" style={{ fontFamily: "var(--mono)", fontSize: "12px" }}>
                No posts yet.
              </p>
            )}
            {seriesSlugs.map((slug) => (
              <SeriesColumn
                key={slug}
                id={slug}
                title={names.get(slug) ?? slug}
                parts={containers.get(slug) ?? []}
              />
            ))}
          </div>
          <DragOverlay>
            {activePart && (
              <div className="series-mod-part series-mod-part-overlay">
                <span className="series-mod-num">{activePart.part || "·"}</span>
                <span className="series-mod-title">{activePart.title}</span>
                <span className={`series-mod-status s-${activePart.status}`}>{activePart.status}</span>
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  );
}

function SeriesColumn({ id, title, parts }: { id: string; title: string; parts: SeriesPart[] }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const { gaps, dupes } = id === UNASSIGNED ? { gaps: [], dupes: [] } : seriesIssues(parts);
  const hasIssue = gaps.length > 0 || dupes.length > 0;
  const max = parts.reduce((m, p) => Math.max(m, p.part), 0);

  return (
    <div
      ref={setNodeRef}
      className={`series-mod${hasIssue ? " has-issue" : ""}${isOver ? " series-mod-drop-zone" : ""}`}
    >
      <div className="series-mod-head">
        <span className="series-mod-name">{title}</span>
        {id !== UNASSIGNED && (
          <span className="series-mod-count">
            {parts.length}/{max} parts
          </span>
        )}
        <span className="series-mod-spacer" />
        {gaps.length > 0 && <span className="series-mod-warn">missing {gaps.join(", ")}</span>}
        {dupes.length > 0 && (
          <span className="series-mod-warn">duplicate {[...new Set(dupes)].join(", ")}</span>
        )}
        {id !== UNASSIGNED && !hasIssue && <span className="series-mod-ok">complete</span>}
      </div>
      <SortableContext items={parts.map((p) => p.slug)} strategy={verticalListSortingStrategy}>
        <div className="series-mod-parts">
          {parts.length === 0 && <div className="series-mod-empty">Drop a post here</div>}
          {parts.map((p) => (
            <SortablePart key={p.slug} part={p} showPart={id !== UNASSIGNED} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function SortablePart({ part, showPart }: { part: SeriesPart; showPart: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: part.slug,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`series-mod-part${isDragging ? " dragging" : ""}`}
      {...attributes}
      {...listeners}
    >
      <span className="series-mod-num">{showPart ? part.part : "⠿"}</span>
      <span className="series-mod-title">{part.title}</span>
      <span className={`series-mod-status s-${part.status}`}>{part.status}</span>
      <Link
        href={`/admin/edit/${part.slug}`}
        className="series-mod-edit"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        edit
      </Link>
    </div>
  );
}
