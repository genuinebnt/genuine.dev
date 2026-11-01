"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import GridLayout, {
  verticalCompactor,
  type Layout,
  type LayoutItem,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import {
  getAnalytics,
  getAnalyticsHealth,
  getAnalyticsLogs,
  getAnalyticsSystem,
  type Card,
  type CompareMode,
  type ContentRow,
  type Dashboard,
  type DiskUsage,
  type Health,
  type Heatmap,
  type LatencyBreakdown,
  type LogRow,
  type Portion,
  type Ranked,
  type StatusPoint,
  type SystemMetricsResponse,
} from "../../lib/admin/analytics";

const RANGES = ["1h", "6h", "1d", "7d", "30d", "90d"] as const;
const COMPARES: { value: CompareMode; label: string }[] = [
  { value: "prev_period", label: "compare: previous period" },
  { value: "prev_week", label: "compare: previous week" },
  { value: "prev_month", label: "compare: previous month" },
  { value: "yoy", label: "compare: year over year" },
  { value: "none", label: "compare: none" },
];
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type Tab = "overview" | "content" | "logs" | "system";
type GridTab = "overview" | "content" | "system";
type WId =
  | "status" | "toppaths" | "heatmap" | "newret" | "latency" | "methods"
  | "topcontent" | "sources" | "devices" | "referrers" | "countries"
  | "sysmem" | "sysdiskmount" | "sysdiskio" | "sysnetio" | "sysload";

const WMETA: Record<WId, { tab: GridTab; title: string; query: string }> = {
  status: { tab: "overview", title: "REQUESTS BY STATUS CODE", query: "sum:requests{service:blog} by {status_class}.as_count()" },
  toppaths: { tab: "overview", title: "TOP PATHS", query: "top(sum:requests{*} by {path}, 8, 'sum')" },
  heatmap: { tab: "overview", title: "TRAFFIC BY HOUR", query: "sum:visitors{*} by {dow, hour} — UTC" },
  newret: { tab: "overview", title: "NEW VS RETURNING", query: "sum:visitors{*} by {visitor_type}" },
  latency: { tab: "overview", title: "LATENCY PERCENTILES", query: "p50/p90/p95/p99:latency{service:blog}" },
  methods: { tab: "overview", title: "REQUESTS BY METHOD", query: "sum:requests{*} by {http.method}" },
  topcontent: { tab: "content", title: "TOP CONTENT", query: "top(sum:visitors{*} by {path}, 10) · avg:read_time{*}" },
  sources: { tab: "content", title: "TRAFFIC SOURCES", query: "sum:visitors{*} by {referrer_class}" },
  devices: { tab: "content", title: "DEVICES", query: "sum:visitors{*} by {device_type}" },
  referrers: { tab: "content", title: "TOP REFERRERS", query: "top(sum:visitors{referrer:*} by {referrer_domain}, 6)" },
  countries: { tab: "content", title: "TOP COUNTRIES", query: "sum:visitors{*} by {country}" },
  sysmem: { tab: "system", title: "MEMORY", query: "avg:system.mem.used{host:*} / avg:system.mem.total{host:*}" },
  sysdiskmount: { tab: "system", title: "DISK USAGE BY MOUNT", query: "avg:system.disk.used{*} by {mount}" },
  sysdiskio: { tab: "system", title: "DISK I/O", query: "avg:system.io.read_bytes{*}, avg:system.io.write_bytes{*}" },
  sysnetio: { tab: "system", title: "NETWORK IN / OUT", query: "avg:system.net.bytes_rcvd{*}, avg:system.net.bytes_sent{*}" },
  sysload: { tab: "system", title: "LOAD AVERAGE", query: "avg:system.load.1{*}, avg:system.load.5{*}, avg:system.load.15{*}" },
};
const CATALOG: WId[] = ["newret", "latency", "methods", "referrers", "countries"];
// Widgets that support a donut ⇄ list view toggle.
const DIST = new Set<WId>(["sources", "devices", "countries", "methods", "sysdiskmount"]);

// iOS-style: each widget offers only the sizes that make sense for its content
// (no free resize). First entry is the default. Heights are chosen to fit content.
type WSize = { label: string; w: number; h: number };
const SIZES: Record<WId, WSize[]> = {
  status: [{ label: "Wide", w: 3, h: 5 }, { label: "Full", w: 4, h: 6 }, { label: "Half", w: 2, h: 5 }],
  toppaths: [{ label: "Wide", w: 2, h: 5 }, { label: "Tall", w: 1, h: 5 }, { label: "Full", w: 4, h: 5 }],
  heatmap: [{ label: "Full", w: 4, h: 6 }, { label: "Half", w: 2, h: 6 }],
  newret: [{ label: "Small", w: 1, h: 4 }, { label: "Wide", w: 2, h: 4 }],
  latency: [{ label: "Wide", w: 2, h: 4 }, { label: "Full", w: 4, h: 4 }, { label: "Small", w: 1, h: 5 }],
  methods: [{ label: "Small", w: 1, h: 4 }, { label: "Wide", w: 2, h: 4 }],
  topcontent: [{ label: "Full", w: 4, h: 8 }, { label: "Half", w: 2, h: 8 }],
  sources: [{ label: "Small", w: 1, h: 5 }, { label: "Wide", w: 2, h: 5 }],
  devices: [{ label: "Small", w: 1, h: 4 }, { label: "Wide", w: 2, h: 4 }],
  referrers: [{ label: "Small", w: 1, h: 4 }, { label: "Wide", w: 2, h: 4 }],
  countries: [{ label: "Small", w: 1, h: 5 }, { label: "Wide", w: 2, h: 5 }],
  sysmem: [{ label: "Wide", w: 2, h: 5 }, { label: "Small", w: 1, h: 5 }, { label: "Full", w: 4, h: 5 }],
  sysdiskmount: [{ label: "Wide", w: 2, h: 5 }, { label: "Small", w: 1, h: 5 }, { label: "Full", w: 4, h: 5 }],
  sysdiskio: [{ label: "Wide", w: 2, h: 4 }, { label: "Full", w: 4, h: 4 }],
  sysnetio: [{ label: "Wide", w: 2, h: 4 }, { label: "Full", w: 4, h: 4 }],
  sysload: [{ label: "Full", w: 4, h: 3 }, { label: "Half", w: 2, h: 3 }],
};

const DEFAULT_LAYOUTS: Record<GridTab, LayoutItem[]> = {
  overview: [
    { i: "status", x: 0, y: 0, w: 3, h: 5, minW: 2, minH: 4 },
    { i: "toppaths", x: 3, y: 0, w: 1, h: 5, minW: 1, minH: 3 },
    { i: "latency", x: 0, y: 5, w: 2, h: 4, minW: 1, minH: 4 },
    { i: "methods", x: 2, y: 5, w: 2, h: 4, minW: 1, minH: 3 },
    { i: "heatmap", x: 0, y: 9, w: 4, h: 6, minW: 2, minH: 5 },
  ],
  content: [
    { i: "topcontent", x: 0, y: 0, w: 4, h: 8, minW: 2, minH: 4 },
    { i: "sources", x: 0, y: 8, w: 2, h: 5, minW: 1, minH: 3 },
    { i: "devices", x: 2, y: 8, w: 2, h: 4, minW: 1, minH: 3 },
  ],
  system: [
    { i: "sysmem", x: 0, y: 0, w: 2, h: 5, minW: 1, minH: 4 },
    { i: "sysdiskmount", x: 2, y: 0, w: 2, h: 5, minW: 1, minH: 4 },
    { i: "sysdiskio", x: 0, y: 5, w: 2, h: 4, minW: 1, minH: 3 },
    { i: "sysnetio", x: 2, y: 5, w: 2, h: 4, minW: 1, minH: 3 },
    { i: "sysload", x: 0, y: 9, w: 4, h: 3, minW: 2, minH: 3 },
  ],
};
const CATALOG_ITEM: Record<WId, LayoutItem> = {
  newret: { i: "newret", x: 3, y: 99, w: 1, h: 5, minW: 1, minH: 4 },
  methods: { i: "methods", x: 0, y: 99, w: 1, h: 4, minW: 1, minH: 3 },
  referrers: { i: "referrers", x: 0, y: 99, w: 2, h: 4, minW: 1, minH: 3 },
  countries: { i: "countries", x: 2, y: 99, w: 2, h: 4, minW: 1, minH: 3 },
  status: DEFAULT_LAYOUTS.overview[0],
  toppaths: DEFAULT_LAYOUTS.overview[1],
  latency: DEFAULT_LAYOUTS.overview[2],
  heatmap: DEFAULT_LAYOUTS.overview[4],
  topcontent: DEFAULT_LAYOUTS.content[0],
  sources: DEFAULT_LAYOUTS.content[1],
  devices: DEFAULT_LAYOUTS.content[2],
  sysmem: DEFAULT_LAYOUTS.system[0],
  sysdiskmount: DEFAULT_LAYOUTS.system[1],
  sysdiskio: DEFAULT_LAYOUTS.system[2],
  sysnetio: DEFAULT_LAYOUTS.system[3],
  sysload: DEFAULT_LAYOUTS.system[4],
};
// Bumped when the default layout changes materially (new widgets), so a stale
// cached arrangement doesn't hide them; the cost is a one-time layout reset.
const LAYOUT_KEY = "analyticsLayoutV3";

function loadLayouts(): Record<GridTab, LayoutItem[]> {
  if (typeof window === "undefined") return DEFAULT_LAYOUTS;
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_LAYOUTS;
    const parsed = JSON.parse(raw) as Partial<Record<GridTab, LayoutItem[]>>;
    const pick = (tab: GridTab) =>
      Array.isArray(parsed[tab]) && parsed[tab]!.length ? parsed[tab]! : DEFAULT_LAYOUTS[tab];
    return { overview: pick("overview"), content: pick("content"), system: pick("system") };
  } catch {
    return DEFAULT_LAYOUTS;
  }
}

function fmt(value: number, decimals: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export default function AnalyticsDashboard({ initialTab = "overview" }: { initialTab?: Tab }) {
  const [range, setRange] = useState("30d");
  const [compare, setCompare] = useState<CompareMode>("prev_period");
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");

  const [tab, setTab] = useState<Tab>(initialTab);
  const [data, setData] = useState<Dashboard | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [logs, setLogs] = useState<LogRow[] | null>(null);
  const [system, setSystem] = useState<SystemMetricsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ago, setAgo] = useState(0);

  const [layouts, setLayouts] = useState<Record<GridTab, LayoutItem[]>>(DEFAULT_LAYOUTS);
  const [addOpen, setAddOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<WId | null>(null);
  const [distView, setDistView] = useState<Record<string, "donut" | "list">>({});
  const editingRef = useRef(false);
  const roRef = useRef<ResizeObserver | null>(null);
  const [width, setWidth] = useState(0);

  // Callback ref: measures whenever the grid container mounts (which only happens
  // after data loads), so the grid always gets the real container width.
  const setContainer = useCallback((el: HTMLDivElement | null) => {
    roRef.current?.disconnect();
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    roRef.current = ro;
  }, []);

  useEffect(() => setLayouts(loadLayouts()), []);
  const persist = useCallback((next: Record<GridTab, LayoutItem[]>) => {
    setLayouts(next);
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }, []);

  const params = useMemo(
    () => (custom ? { from: custom.from, to: custom.to, compare } : { range, compare }),
    [custom, range, compare],
  );

  useEffect(() => {
    let live = true;
    getAnalytics(params)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(String(e)));
    return () => { live = false; };
  }, [params]);

  useEffect(() => {
    let live = true;
    const load = () => getAnalyticsHealth().then((h) => live && (setHealth(h), setAgo(0))).catch(() => {});
    load();
    const poll = setInterval(load, 12000);
    const tick = setInterval(() => live && setAgo((s) => s + 1), 1000);
    return () => { live = false; clearInterval(poll); clearInterval(tick); };
  }, []);

  useEffect(() => {
    if (tab !== "logs") return;
    let live = true;
    const load = () => getAnalyticsLogs({ ...params, limit: 100 }).then((l) => live && setLogs(l)).catch(() => {});
    load();
    const poll = setInterval(load, 5000);
    return () => { live = false; clearInterval(poll); };
  }, [tab, params]);

  // Matches the backend collector's own 2s tick (infra::system_metrics) —
  // polling faster would just re-fetch the same cached snapshot.
  useEffect(() => {
    if (tab !== "system") return;
    let live = true;
    const load = () => getAnalyticsSystem().then((s) => live && setSystem(s)).catch(() => {});
    load();
    const poll = setInterval(load, 2000);
    return () => { live = false; clearInterval(poll); };
  }, [tab]);

  const pickRange = useCallback((r: string) => {
    setCustom(null);
    setCustomOpen(false);
    setRange(r);
  }, []);

  function applyCustom() {
    if (draftFrom && draftTo) {
      setCustom({ from: draftFrom, to: draftTo });
      setRange("custom");
    }
    setCustomOpen(false);
  }
  function zoomTo(from: string, to: string) {
    setCustom({ from, to });
    setRange("custom");
  }

  function onLayoutChange(next: Layout) {
    if (tab === "logs") return;
    const key = tab as GridTab;
    // Ignore RGL's initial synthetic call; only persist real drag/resize edits.
    if (!editingRef.current) return;
    editingRef.current = false;
    persist({ ...layouts, [key]: [...next] });
  }

  function removeWidget(id: WId) {
    const key = WMETA[id].tab;
    persist({ ...layouts, [key]: layouts[key].filter((it) => it.i !== id) });
    setMenuFor(null);
  }
  function resizeWidget(id: WId, w: number, h: number) {
    const key = WMETA[id].tab;
    editingRef.current = true; // let compaction persist through onLayoutChange
    persist({ ...layouts, [key]: layouts[key].map((it) => (it.i === id ? { ...it, w, h } : it)) });
    setMenuFor(null);
  }
  function addWidget(id: WId) {
    const key = WMETA[id].tab;
    if (!layouts[key].some((it) => it.i === id)) {
      persist({ ...layouts, [key]: [...layouts[key], { ...CATALOG_ITEM[id], y: 99 }] });
    }
    setAddOpen(false);
  }

  if (error) {
    return (<><div className="ts-page-title">Analytics</div><div className="dd-error">Couldn’t load analytics — {error}</div></>);
  }
  if (!data) {
    return (<><div className="ts-page-title">Analytics</div><div className="dd-loading">Loading dashboard…</div></>);
  }

  // "logs" doesn't use the draggable widget grid; the other three tabs do.
  const currentTab: GridTab | null =
    tab === "overview" || tab === "content" || tab === "system" ? tab : null;
  // On a phone, collapse the 4-col grid to a single stacked column and drop
  // drag/resize (fiddly on touch, and there's no room to arrange tiles anyway).
  const mobile = width > 0 && width < 640;
  const available = CATALOG.filter(
    (id) => currentTab && WMETA[id].tab === currentTab && !layouts[currentTab].some((it) => it.i === id),
  );

  const renderBody = (id: WId) => {
    switch (id) {
      case "status": return (<><StatusChart series={data.status_series} onZoom={zoomTo} /><Legend /></>);
      case "toppaths": return <RankedList rows={data.top_paths} />;
      case "heatmap": return <HeatmapView heatmap={data.heatmap} />;
      case "newret": return <NewReturning rows={data.new_returning} />;
      case "latency": return <LatencyPercentiles data={data.latency} />;
      case "methods": return <Distribution rows={data.methods} view={distView.methods ?? "list"} />;
      case "topcontent": return <ContentTable rows={data.top_content} />;
      case "sources": return <Distribution rows={data.sources} view={distView.sources ?? "donut"} />;
      case "devices": return <Distribution rows={data.devices} view={distView.devices ?? "donut"} />;
      case "referrers": return <RankedList rows={data.referrers} />;
      case "countries": return <Distribution rows={data.countries} view={distView.countries ?? "donut"} />;
      // Guarded by `currentTab !== "system" || system` at the call site below.
      case "sysmem": return <MemorySwapStat data={system!} />;
      case "sysdiskmount": return <Distribution rows={diskPortions(system!)} view={distView.sysdiskmount ?? "donut"} valueFormatter={formatBytes} />;
      case "sysdiskio": return <DiskIoStat data={system!} />;
      case "sysnetio": return <NetIoStat data={system!} />;
      case "sysload": return <LoadAverageStat data={system!} />;
    }
  };

  return (
    <div className="dd-root" onClick={() => { if (menuFor) setMenuFor(null); if (addOpen) setAddOpen(false); }}>
      <div className="dd-toolbar">
        <span className="dd-tag">service<b>:</b>blog</span>
        <span className="dd-tag">env<b>:</b>prod</span>
        <span className="dd-tag">region<b>:</b>*</span>
        <div className="dd-spacer" />
        <div className="dd-live" style={(health?.components.every((c) => c.ok) ?? true) ? undefined : { color: "var(--warn)" }}>
          <span className="dd-live-dot" /> Live · {ago}s ago
        </div>
        {currentTab && (
          <button type="button" className="dd-btn" title="Reset widgets to a tidy default layout" onClick={(e) => { e.stopPropagation(); persist(DEFAULT_LAYOUTS); }}>⤢ Auto-arrange</button>
        )}
        {currentTab && (
          <div className="dd-addw-wrap" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dd-btn dd-primary" onClick={() => setAddOpen((o) => !o)}>+ Widget</button>
            {addOpen && (
              <div className="dd-addw-pop dd-open">
                <div className="dd-addw-head">Add widget</div>
                {available.length === 0 && <div className="dd-addw-empty">All widgets are on this tab.</div>}
                {available.map((id) => (
                  <div className="dd-addw-item" key={id}>
                    <div>
                      <div className="dd-addw-name">{WMETA[id].title.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}</div>
                      <div className="dd-addw-sub">{WMETA[id].tab} tab</div>
                    </div>
                    <button type="button" className="dd-addw-btn" onClick={() => addWidget(id)}>+ Add</button>
                  </div>
                ))}
                <div className="dd-addw-reset" onClick={() => { persist(DEFAULT_LAYOUTS); setAddOpen(false); }}>↺ Reset layout</div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="dd-window-bar">
        <div className="dd-window-main">
          <span className="dd-window-icon" aria-hidden>◷</span>
          <span className="dd-window-label">{data.window.label}</span>
          <span className="dd-window-days">{data.window.days}</span>
          {custom && (<span className="dd-zoom-chip">zoomed<span className="dd-zoom-chip-x" onClick={() => pickRange("30d")}>✕</span></span>)}
        </div>
        {data.window.compare_label && <span className="dd-window-compare">{data.window.compare_label}</span>}
        <div className="dd-spacer" />
        <select className="dd-compare-select" value={compare} onChange={(e) => setCompare(e.target.value as CompareMode)}>
          {COMPARES.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
        </select>
        <div className="dd-time-group">
          {RANGES.map((r) => (
            <button key={r} type="button" className={`dd-time-btn${range === r && !custom ? " dd-sel" : ""}`} onClick={() => pickRange(r)}>{r}</button>
          ))}
          <div className="dd-custom-wrap" onClick={(e) => e.stopPropagation()}>
            <button type="button" className={`dd-time-btn dd-time-btn-custom${custom ? " dd-sel" : ""}`} onClick={() => setCustomOpen((o) => !o)}>Custom ▾</button>
            {customOpen && (
              <div className="dd-custom-pop dd-open">
                <div className="dd-date-row"><label>From</label><input type="date" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)} /></div>
                <div className="dd-date-row"><label>To</label><input type="date" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} /></div>
                <div className="dd-custom-actions">
                  <button type="button" className="dd-btn" onClick={() => setCustomOpen(false)}>Cancel</button>
                  <button type="button" className="dd-btn dd-primary" onClick={applyCustom}>Apply</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="dd-subtabs">
        {(["overview", "content", "logs", "system"] as Tab[]).map((t) => (
          <button key={t} type="button" className={`dd-subtab${tab === t ? " dd-subtab-active" : ""}`} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="dd-grid-4">{data.cards.map((c) => (<StatCard key={c.key} card={c} />))}</div>
      )}
      {tab === "system" && <SystemSummary data={system} />}

      {currentTab && (
        <div ref={setContainer} className="dd-rgl-wrap">
          {width > 0 && (currentTab !== "system" || system) && (
            <GridLayout
              key={currentTab}
              className="dd-rgl"
              width={width}
              layout={layouts[currentTab]}
              gridConfig={{ cols: mobile ? 1 : 4, rowHeight: 54, margin: [10, 10], containerPadding: [0, 0] }}
              dragConfig={{ enabled: !mobile, handle: ".dd-w-drag", cancel: ".dd-w-menu,.dd-w-menu-pop,.dd-view-toggle" }}
              resizeConfig={{ enabled: !mobile, handles: ["se"] }}
              compactor={verticalCompactor}
              onDragStart={() => { editingRef.current = true; }}
              onResizeStart={() => { editingRef.current = true; }}
              onLayoutChange={onLayoutChange}
            >
              {layouts[currentTab].map((item) => {
                const id = item.i as WId;
                return (
                  <div key={id} className={`dd-w${menuFor === id ? " dd-menu-open" : ""}`}>
                    <div className="dd-w-head dd-w-drag" title="Drag to move · resize from the corner">
                      <span className="dd-w-grip" aria-hidden>⠿</span>
                      <span className="dd-w-title">{WMETA[id].title}</span>
                      {DIST.has(id) && (
                        <span className="dd-view-toggle" onClick={(e) => e.stopPropagation()}>
                          {(["donut", "list"] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              className={(distView[id] ?? "donut") === v ? "sel" : ""}
                              onClick={() => setDistView((prev) => ({ ...prev, [id]: v }))}
                            >
                              {v === "donut" ? "pie" : "list"}
                            </button>
                          ))}
                        </span>
                      )}
                      <span className="dd-w-menu" onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === id ? null : id); }} role="button" tabIndex={0}>⋯</span>
                      {menuFor === id && (
                        <div className="dd-w-menu-pop" onClick={(e) => e.stopPropagation()}>
                          {SIZES[id].length > 1 && (
                            <>
                              <div className="dd-w-menu-label">size</div>
                              <div className="dd-w-sizes">
                                {SIZES[id].map((s) => (
                                  <button
                                    key={s.label}
                                    type="button"
                                    className={`dd-w-size${item.w === s.w && item.h === s.h ? " sel" : ""}`}
                                    onClick={() => resizeWidget(id, s.w, s.h)}
                                  >
                                    {s.label}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                          <div className="dd-w-menu-item" onClick={() => removeWidget(id)}>Remove</div>
                        </div>
                      )}
                    </div>
                    <div className="dd-w-query">{WMETA[id].query}</div>
                    <div className={`dd-w-body${id === "topcontent" ? " dd-w-body-scroll" : ""}`}>{renderBody(id)}</div>
                  </div>
                );
              })}
            </GridLayout>
          )}
        </div>
      )}

      {tab === "logs" && <LogsTab logs={logs} />}

      {tab === "overview" && <StatusStripFooter health={health} ago={ago} />}
    </div>
  );
}

const STATUS_MEANING: Record<number, string> = {
  200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 206: "Partial Content", 304: "Not Modified",
  301: "Moved Permanently", 302: "Found", 307: "Temporary Redirect", 308: "Permanent Redirect",
  400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed",
  409: "Conflict", 413: "Payload Too Large", 422: "Unprocessable Entity", 429: "Too Many Requests",
  500: "Internal Server Error", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout",
};
function statusMeaning(status: number): string {
  return STATUS_MEANING[status] ?? (status < 300 ? "Success" : status < 400 ? "Redirect" : status < 500 ? "Client Error" : "Server Error");
}

/** Client-side percentile over the loaded log window — exact for the ≤500 rows
 *  the endpoint returns, no need to round-trip a query for a live tail. */
function percentileOf(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

const LOG_CLASSES = [
  { key: "2xx", cls: "s2", color: "var(--green)" },
  { key: "3xx", cls: "s3", color: "var(--blue)" },
  { key: "4xx", cls: "s4", color: "var(--warn)" },
  { key: "5xx", cls: "s5", color: "var(--red)" },
] as const;

/** What kind of request this path represents, from its shape alone. */
function classifyRequest(path: string): string {
  if (path.startsWith("/api")) return "API call";
  if (path === "/feed.xml" || path === "/feed.json" || path === "/sitemap.xml") return "Feed / sitemap";
  if (path.startsWith("/newsletter")) return "Newsletter action";
  if (/\.[a-z0-9]{2,5}$/i.test(path)) return "Static asset";
  return "Page view";
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]);
function methodSemantics(method: string): string {
  const m = method.toUpperCase();
  return `${SAFE_METHODS.has(m) ? "safe" : "unsafe"}${IDEMPOTENT_METHODS.has(m) ? " · idempotent" : ""}`;
}

/** Where this row's latency falls among the loaded window (sorted ascending):
 *  the share of requests at least as fast as it. */
function latencyPercentile(sortedAsc: number[], value: number): number {
  if (!sortedAsc.length) return 0;
  let count = 0;
  for (const v of sortedAsc) { if (v <= value) count += 1; else break; }
  return Math.round((count / sortedAsc.length) * 100);
}

/** Segmented status-class bar over the loaded window; each segment is also the
 *  filter control (click to narrow the table, click again to clear). */
function StatusDistBar({ rows, active, onPick }: { rows: LogRow[]; active: string | null; onPick: (c: string | null) => void }) {
  const counts = LOG_CLASSES.map((c) => rows.filter((r) => `${Math.floor(r.status / 100)}xx` === c.key).length);
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="dd-log-dist" role="group" aria-label="filter by status class">
      {LOG_CLASSES.map((c, i) => counts[i] > 0 && (
        <button
          key={c.key}
          type="button"
          className={`dd-log-dist-seg ${c.cls}${active && active !== c.key ? " dim" : ""}${active === c.key ? " sel" : ""}`}
          style={{ width: `${(counts[i] / total) * 100}%`, background: c.color }}
          onClick={() => onPick(active === c.key ? null : c.key)}
          title={`${c.key} · ${counts[i]} (${Math.round((counts[i] / total) * 100)}%) — click to ${active === c.key ? "clear" : "filter"}`}
        />
      ))}
    </div>
  );
}

function LogStat({ value, label, tone }: { value: string; label: string; tone?: string }) {
  return (
    <div className="dd-log-stat">
      <span className={`dd-log-stat-num${tone ? ` ${tone}` : ""}`}>{value}</span>
      <span className="dd-log-stat-lab">{label}</span>
    </div>
  );
}

function LogRowItem({ row, p95, sortedLat, expanded, onToggle }: { row: LogRow; p95: number; sortedLat: number[]; expanded: boolean; onToggle: () => void }) {
  const [copied, setCopied] = useState(false);
  const cls = Math.floor(row.status / 100);
  const slow = p95 > 0 && row.latency_ms > p95;
  const pctile = latencyPercentile(sortedLat, row.latency_ms);
  const copyLine = () => {
    const line = `${row.method} ${row.path} → ${row.status} ${statusMeaning(row.status)} · ${row.latency_ms}ms · ${row.time}`;
    navigator.clipboard?.writeText(line).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1400); }).catch(() => {});
  };
  return (
    <>
      <div
        className={`dd-log-row${expanded ? " expanded" : ""}`}
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
      >
        <span className="dd-log-caret" aria-hidden>{expanded ? "▾" : "▸"}</span>
        <span className="dd-log-time">{row.time}</span>
        <span className={`dd-log-method ${row.method.toLowerCase()}`}>{row.method}</span>
        <span className="dd-log-path">{row.path}</span>
        <span className={`dd-log-status s${cls}`}>{row.status}</span>
        <span className={`dd-log-latency${slow ? " slow" : ""}`}>{row.latency_ms}ms</span>
        <span className="dd-log-ip">{row.ip ?? "—"}</span>
      </div>
      {expanded && (
        <div className="dd-log-detail">
          <div className="dd-log-req">
            <span className={`dd-log-method ${row.method.toLowerCase()}`}>{row.method}</span>
            <span className="dd-log-req-path">{row.path}</span>
            <button type="button" className="dd-log-copy" onClick={(e) => { e.stopPropagation(); copyLine(); }}>{copied ? "✓ copied" : "copy"}</button>
          </div>
          <div className="dd-log-latbar" title={`p95 for the loaded window is ${p95}ms`}>
            <div className="dd-log-latbar-fill" style={{ width: `${p95 > 0 ? Math.min(100, (row.latency_ms / (p95 * 1.5)) * 100) : 6}%`, background: slow ? "var(--warn)" : "var(--blue)" }} />
            {p95 > 0 && <span className="dd-log-latbar-mark" />}
          </div>
          <div className="dd-log-latnote">
            {sortedLat.length > 1 ? <>faster than <b>{100 - pctile}%</b> of the {sortedLat.length} loaded requests · {slow ? "above" : "within"} p95</> : "only request in the window"}
          </div>
          <div className="dd-log-kv-grid">
            <div className="dd-log-kv"><span className="dd-log-k">status</span><span className="dd-log-v"><span className={`dd-log-status s${cls}`}>{row.status}</span> {statusMeaning(row.status)}</span></div>
            <div className="dd-log-kv"><span className="dd-log-k">latency</span><span className="dd-log-v">{row.latency_ms} ms · p{pctile}</span></div>
            <div className="dd-log-kv"><span className="dd-log-k">category</span><span className="dd-log-v">{classifyRequest(row.path)}</span></div>
            <div className="dd-log-kv"><span className="dd-log-k">method</span><span className="dd-log-v">{row.method} · {methodSemantics(row.method)}</span></div>
            <div className="dd-log-kv"><span className="dd-log-k">client ip</span><span className="dd-log-v">{row.ip ?? "not recorded"}</span></div>
            <div className="dd-log-kv"><span className="dd-log-k">time</span><span className="dd-log-v">{row.time}</span></div>
            <div className="dd-log-kv dd-log-kv-wide"><span className="dd-log-k">path</span><span className="dd-log-v dd-log-v-path">{row.path}</span></div>
          </div>
        </div>
      )}
    </>
  );
}

function LogsTab({ logs }: { logs: LogRow[] | null }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const all = logs ?? [];
  const sortedLat = [...all.map((r) => r.latency_ms)].sort((a, b) => a - b);
  const p95 = percentileOf(all.map((r) => r.latency_ms), 95);
  const p50 = percentileOf(all.map((r) => r.latency_ms), 50);
  const errors = all.filter((r) => r.status >= 400).length;
  const errRate = all.length ? (errors / all.length) * 100 : 0;

  const filtered = all.filter((row) => {
    if (statusFilter && `${Math.floor(row.status / 100)}xx` !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!row.path.toLowerCase().includes(q) && !`${row.status}`.includes(q) && !row.method.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="dd-w">
      <div className="dd-log-summary">
        <LogStat value={all.length.toLocaleString()} label="requests loaded" />
        <LogStat value={`${errRate.toFixed(1)}%`} label="error rate" tone={errors ? "warn" : "green"} />
        <LogStat value={`${p50}ms`} label="p50 latency" />
        <LogStat value={`${p95}ms`} label="p95 latency" tone={p95 > 500 ? "warn" : undefined} />
      </div>
      <div className="dd-log-filter-row">
        <input className="dd-log-search" placeholder="Search path, method or status…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <StatusDistBar rows={all} active={statusFilter} onPick={setStatusFilter} />
        <div className="dd-log-legend">
          {LOG_CLASSES.map((c) => (
            <span key={c.key} className={`dd-log-legend-item${statusFilter && statusFilter !== c.key ? " dim" : ""}`}>
              <span className="dd-log-legend-dot" style={{ background: c.color }} />{c.key}
            </span>
          ))}
        </div>
        <div className="dd-spacer" />
        <span className="dd-status-time">{logs ? `${filtered.length} shown · tailing` : "loading…"}</span>
      </div>
      <div className="dd-w-head"><span className="dd-w-title">LIVE REQUEST LOG</span></div>
      <div className="dd-w-query">logs: service:blog status:{statusFilter ?? "*"} | tail -f</div>
      <div className="dd-log-head">
        <span style={{ width: 14, flexShrink: 0 }} />
        <span className="dd-c-time">time</span><span className="dd-c-method">method</span>
        <span className="dd-c-path">path</span><span className="dd-c-status">status</span>
        <span className="dd-c-latency">latency</span><span className="dd-c-ip">ip</span>
      </div>
      {filtered.map((row, i) => (
        <LogRowItem key={i} row={row} p95={p95} sortedLat={sortedLat} expanded={expanded === i} onToggle={() => setExpanded((e) => (e === i ? null : i))} />
      ))}
      {logs && filtered.length === 0 && <div className="dd-empty">No matching requests.</div>}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

const formatRate = (bytesPerSec: number) => `${formatBytes(bytesPerSec)}/s`;

function formatUptime(secs: number): string {
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}

/** Bar height is a percentage of the series' own max, so a quiet metric
 *  (e.g. disk I/O at rest) doesn't look artificially flat. */
function Sparkline({ values, tone, style }: { values: number[]; tone?: string; style?: CSSProperties }) {
  const max = Math.max(...values, 1);
  return (
    <div className={`dd-spark${tone ? ` ${tone}` : ""}`} style={style}>
      {values.map((v, i) => (
        <div key={i} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function primaryDiskOf(current: SystemMetricsResponse["current"]): DiskUsage | undefined {
  return current.disks.find((d) => d.mount === "/") ?? current.disks[0];
}
function diskPctOf(d: DiskUsage | undefined): number {
  return d && d.total_bytes ? (d.used_bytes / d.total_bytes) * 100 : 0;
}

/** Status strip + the four always-visible stat cards for the System tab —
 *  unlike its widgets below, this summary row isn't draggable/resizable,
 *  mirroring how Overview keeps its stat-card row outside the widget grid. */
function SystemSummary({ data }: { data: SystemMetricsResponse | null }) {
  if (!data) {
    return (
      <div className="dd-w">
        <div className="dd-w-body">
          <span className="dim">Loading system metrics…</span>
        </div>
      </div>
    );
  }
  const { current, history } = data;
  const cpuHistory = history.map((h) => h.cpu_pct);
  const memPctOf = (h: typeof current) => (h.mem_total_bytes ? (h.mem_used_bytes / h.mem_total_bytes) * 100 : 0);
  const memHistory = history.map(memPctOf);
  const memPct = memPctOf(current);
  const primaryDisk = primaryDiskOf(current);
  const diskPct = diskPctOf(primaryDisk);
  const diskHistory = history.map((h) =>
    diskPctOf(h.disks.find((d) => d.mount === primaryDisk?.mount) ?? h.disks[0]),
  );
  const netTotal = current.net_rx_bytes_per_sec + current.net_tx_bytes_per_sec;
  const netHistory = history.map((h) => h.net_rx_bytes_per_sec + h.net_tx_bytes_per_sec);
  const swapPct = current.swap_total_bytes ? (current.swap_used_bytes / current.swap_total_bytes) * 100 : 0;

  return (
    <>
      <div className="dd-status-strip">
        <div className="dd-status-item">
          <span className="dd-status-dot" />host — up {current.uptime_secs === null ? "—" : formatUptime(current.uptime_secs)}
        </div>
        <div className="dd-status-divider" />
        <div className="dd-status-item">
          <span className="dd-status-dot" />
          load avg — {current.load_average ? `${current.load_average.one.toFixed(2)}, ${current.load_average.five.toFixed(2)}, ${current.load_average.fifteen.toFixed(2)}` : "—"}
        </div>
        <div className="dd-status-divider" />
        <div className="dd-status-item">
          <span className={`dd-status-dot${diskPct > 80 ? " warn" : ""}`} />
          disk — {diskPct.toFixed(0)}% used ({primaryDisk?.mount ?? "/"})
        </div>
        <div className="dd-status-divider" />
        <div className="dd-status-item">
          <span className="dd-status-dot" />swap — {swapPct.toFixed(0)}% used
        </div>
      </div>

      <div className="dd-grid-4">
        <div className="dd-w">
          <div className="dd-w-head"><span className="dd-w-title">CPU USAGE</span></div>
          <div className="dd-w-body">
            <div className="dd-bignum acc">
              {current.cpu_pct.toFixed(0)}
              <span className="dd-bignum-unit"> %</span>
            </div>
            <Sparkline values={cpuHistory} />
          </div>
        </div>
        <div className="dd-w">
          <div className="dd-w-head"><span className="dd-w-title">MEMORY USAGE</span></div>
          <div className="dd-w-body">
            <div className="dd-bignum blue">
              {memPct.toFixed(0)}
              <span className="dd-bignum-unit"> %</span>
            </div>
            <div className="dd-bignum-sub">
              {formatBytes(current.mem_used_bytes)} / {formatBytes(current.mem_total_bytes)}
            </div>
            <Sparkline values={memHistory} tone="blue" />
          </div>
        </div>
        <div className="dd-w">
          <div className="dd-w-head"><span className="dd-w-title">DISK USAGE ({primaryDisk?.mount ?? "/"})</span></div>
          <div className="dd-w-body">
            <div className="dd-bignum warn">
              {diskPct.toFixed(0)}
              <span className="dd-bignum-unit"> %</span>
            </div>
            <div className="dd-bignum-sub">
              {primaryDisk ? `${formatBytes(primaryDisk.used_bytes)} / ${formatBytes(primaryDisk.total_bytes)}` : "—"}
            </div>
            <Sparkline values={diskHistory} tone="warn" />
          </div>
        </div>
        <div className="dd-w">
          <div className="dd-w-head"><span className="dd-w-title">NETWORK I/O</span></div>
          <div className="dd-w-body">
            <div className="dd-bignum green">{formatRate(netTotal)}</div>
            <Sparkline values={netHistory} tone="green" />
          </div>
        </div>
      </div>
    </>
  );
}

/** A used/free split rendered with the same big-number + bar + legend shape
 *  as `NewReturning`, so Memory and Swap read consistently with the rest of
 *  the dashboard's two-part breakdowns. */
function ResourceUsageStat({
  label,
  usedBytes,
  totalBytes,
  colorClass,
}: {
  label: string;
  usedBytes: number;
  totalBytes: number;
  colorClass: "mem" | "swap";
}) {
  const pct = totalBytes ? (usedBytes / totalBytes) * 100 : 0;
  const freeBytes = Math.max(totalBytes - usedBytes, 0);
  return (
    <div className="dd-nr">
      <div className="dd-nr-heads">
        <div className="dd-nr-total">
          <span className="dd-nr-num">{formatBytes(usedBytes)}</span>
          <span className="dd-nr-lab">{label} used</span>
        </div>
        <div className="dd-nr-total dd-nr-rate">
          <span className="dd-nr-num">{pct.toFixed(0)}%</span>
          <span className="dd-nr-lab">of {formatBytes(totalBytes)}</span>
        </div>
      </div>
      <div className="dd-nr-bar">
        <div className={`dd-nr-seg ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="dd-nr-legend">
        <div className="dd-nr-leg">
          <span className={`dd-nr-dot ${colorClass}`} /> Used
          <b>{pct.toFixed(0)}%</b>
          <span className="dd-nr-cnt">{formatBytes(usedBytes)}</span>
        </div>
        <div className="dd-nr-leg">
          <span className="dd-nr-dot free" /> Free
          <b>{(100 - pct).toFixed(0)}%</b>
          <span className="dd-nr-cnt">{formatBytes(freeBytes)}</span>
        </div>
      </div>
    </div>
  );
}

function MemorySwapStat({ data }: { data: SystemMetricsResponse }) {
  const { current } = data;
  return (
    <div className="dd-nr-stack">
      <ResourceUsageStat label="Memory" usedBytes={current.mem_used_bytes} totalBytes={current.mem_total_bytes} colorClass="mem" />
      {current.swap_total_bytes > 0 && (
        <ResourceUsageStat label="Swap" usedBytes={current.swap_used_bytes} totalBytes={current.swap_total_bytes} colorClass="swap" />
      )}
    </div>
  );
}

/** Each mount's share of total used space across all reported disks — bind
 *  mounts of the same underlying filesystem will show up as separate, equally
 *  weighted slices, since sysinfo reports them as distinct disks. */
function diskPortions(data: SystemMetricsResponse): Portion[] {
  const disks = data.current.disks;
  const total = disks.reduce((s, d) => s + d.used_bytes, 0) || 1;
  return disks.map((d) => ({ label: d.mount, value: d.used_bytes, pct: (d.used_bytes / total) * 100 }));
}

/** Two labelled sparkline rows (read/write, in/out) that grow to fill the widget
 *  height so a tall widget doesn't leave dead space below the charts. */
function DualSparkStat({ rows }: { rows: { label: string; values: number[]; tone: string; value: string }[] }) {
  return (
    <div className="dd-dual-fill">
      {rows.map((r) => (
        <div className="dd-dual-row" key={r.label}>
          <span className="dd-dual-label">{r.label}</span>
          <Sparkline values={r.values} tone={r.tone} style={{ flex: 1, height: "72%", marginTop: 0 }} />
          <span className="dd-dual-val">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function DiskIoStat({ data }: { data: SystemMetricsResponse }) {
  const { current, history } = data;
  return (
    <DualSparkStat
      rows={[
        { label: "read", values: history.map((h) => h.disk_read_bytes_per_sec), tone: "blue", value: formatRate(current.disk_read_bytes_per_sec) },
        { label: "write", values: history.map((h) => h.disk_write_bytes_per_sec), tone: "purple", value: formatRate(current.disk_write_bytes_per_sec) },
      ]}
    />
  );
}

function NetIoStat({ data }: { data: SystemMetricsResponse }) {
  const { current, history } = data;
  return (
    <DualSparkStat
      rows={[
        { label: "in", values: history.map((h) => h.net_rx_bytes_per_sec), tone: "green", value: formatRate(current.net_rx_bytes_per_sec) },
        { label: "out", values: history.map((h) => h.net_tx_bytes_per_sec), tone: "acc", value: formatRate(current.net_tx_bytes_per_sec) },
      ]}
    />
  );
}

function formatLoad(value: number | undefined): string {
  return value === undefined ? "—" : value.toFixed(2);
}

function LoadAverageStat({ data }: { data: SystemMetricsResponse }) {
  const { current, history } = data;
  return (
    <div className="dd-load">
      <div className="dd-load-row">
        <div className="dd-load-item"><span className="dd-load-num">{formatLoad(current.load_average?.one)}</span><span className="dd-load-lab">1 min</span></div>
        <div className="dd-load-item"><span className="dd-load-num">{formatLoad(current.load_average?.five)}</span><span className="dd-load-lab">5 min</span></div>
        <div className="dd-load-item"><span className="dd-load-num">{formatLoad(current.load_average?.fifteen)}</span><span className="dd-load-lab">15 min</span></div>
      </div>
      <Sparkline values={history.flatMap((h) => (h.load_average ? [h.load_average.one] : []))} tone="acc" style={{ flex: 1, minHeight: 22, marginTop: 0 }} />
    </div>
  );
}

function StatusStripFooter({ health, ago }: { health: Health | null; ago: number }) {
  const components = health?.components ?? [];
  return (
    <div className="dd-status-strip dd-status-footer">
      {components.map((c, i) => (
        <span key={c.label} style={{ display: "contents" }}>
          {i > 0 && <span className="dd-status-divider" />}
          <span className="dd-status-item"><span className={`dd-status-dot${c.ok ? "" : " warn"}`} />{c.label} — {c.detail}</span>
        </span>
      ))}
      <div className="dd-spacer" />
      <span className="dd-status-time">updated {ago}s ago</span>
    </div>
  );
}

function StatCard({ card }: { card: Card }) {
  const good = card.delta ? (card.delta.direction === "up") === card.good_up : true;
  const arrow = card.delta?.direction === "up" ? "▲" : "▼";
  return (
    <div className="dd-w">
      <div className="dd-w-head"><span className="dd-w-title">{card.label}</span></div>
      <div className="dd-w-body">
        <div className={`dd-bignum ${card.tone}`}>{fmt(card.value, card.decimals)}{card.unit && <span className="dd-bignum-unit"> {card.unit}</span>}</div>
        <div className={`dd-bignum-delta ${good ? "up" : "down"}`}>{card.delta ? `${arrow} ${fmt(card.delta.pct, 1)}%` : (card.note ?? "no comparison")}</div>
        <Spark values={card.spark} tone={card.tone} />
      </div>
    </div>
  );
}

function Spark({ values, tone }: { values: number[]; tone: string }) {
  const max = Math.max(...values, 1);
  return (<div className={`dd-spark ${tone}`}>{values.map((v, i) => (<div key={i} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />))}</div>);
}

/** Axis ticks stay legible in a narrow widget: 1200 -> "1.2k". */
function compactNumber(value: number): string {
  const n = Math.round(value);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

/**
 * Round an axis maximum up to a whole number of "nice" gridline steps. Scaling bars to
 * the raw maximum makes the tallest bar touch the top gridline and read as clipped;
 * rounding up leaves headroom and gives the four ticks round values. Rounding the *step*
 * (rather than the max itself) avoids wasting half the chart when the max is just over a
 * power of ten — 1001 becomes 1200, not 2000.
 */
function niceAxisMax(value: number, divisions = 4): number {
  if (value <= 0) return 1;
  const rough = value / divisions;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const nice = normalized < 1.5 ? 1 : normalized < 3 ? 2 : normalized < 7 ? 5 : 10;
  // Request counts are integers, so never step in fractions.
  const step = Math.max(1, nice * magnitude);
  return Math.ceil(value / step) * step;
}

function StatusChart({ series, onZoom }: { series: StatusPoint[]; onZoom: (from: string, to: string) => void }) {
  // Columns are mapped against the plot body, not the wrapper — the wrapper carries the
  // y-axis gutter, and measuring that would offset every drag-to-zoom selection.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  const maxTotal = Math.max(...series.map((p) => p.total), 1);
  const axisMax = niceAxisMax(maxTotal);
  const step = Math.ceil(series.length / 16);
  const colAt = (clientX: number): number => {
    const el = bodyRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.min(series.length - 1, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * series.length)));
  };
  const overlay = sel && sel.a !== sel.b ? (() => {
    const [lo, hi] = [Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)];
    return { left: `${(lo / series.length) * 100}%`, width: `${((hi - lo + 1) / series.length) * 100}%` };
  })() : null;
  return (
    <div
      className="dd-chart-zoom-wrap"
      onMouseDown={(e) => { e.stopPropagation(); setSel({ a: colAt(e.clientX), b: colAt(e.clientX) }); }}
      onMouseMove={(e) => sel && setSel({ a: sel.a, b: colAt(e.clientX) })}
      onMouseUp={() => { if (sel) { const [lo, hi] = [Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)]; if (hi > lo) onZoom(series[lo].iso, series[hi].iso); } setSel(null); }}
      onMouseLeave={() => setSel(null)}
    >
      <div className="dd-chart-body" ref={bodyRef}>
      {/* Gridlines give the space above the bars a meaning — without a scale a couple
          of spikes make every other column unreadable and the widget look empty. */}
      <div className="dd-chart-grid" aria-hidden>
        {[1, 0.75, 0.5, 0.25].map((t) => (
          <div className="dd-grid-line" key={t} style={{ bottom: `${t * 100}%` }}>
            <span className="dd-grid-tick">{compactNumber(axisMax * t)}</span>
          </div>
        ))}
      </div>
      <div className="dd-stack-chart">
        {series.map((p, i) => (
          <div className="dd-stack-col-wrap" key={i}>
            <div className="dd-stack-plot">
              <div className="dd-stack-col" style={{ height: `${(p.total / axisMax) * 100}%`, "--i": i } as CSSProperties} title={`${p.label}: ${p.total} reqs`}>
                {p.total > 0 && ([["s5xx", p.s5], ["s4xx", p.s4], ["s3xx", p.s3], ["s2xx", p.s2]] as const).map(([cls, val]) => val > 0 && <div key={cls} className={`dd-stack-seg ${cls}`} style={{ height: `${(val / p.total) * 100}%`, minHeight: "2px" }} />)}
              </div>
            </div>
            <span className="dd-stack-label">{i % step === 0 ? p.label : " "}</span>
          </div>
        ))}
      </div>
      {overlay && <div className="dd-drag-overlay" style={overlay} />}
      </div>
    </div>
  );
}

function Legend() {
  const items = [["2xx", "var(--green)"], ["3xx", "var(--blue)"], ["4xx", "var(--warn)"], ["5xx", "var(--red)"]] as const;
  return (<div className="dd-leg">{items.map(([label, color]) => (<div className="dd-leg-item" key={label}><span className="dd-leg-dot" style={{ background: color }} />{label}</div>))}</div>);
}

function RankedList({ rows }: { rows: Ranked[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="dd-toplist">
      {rows.map((r, i) => (
        <div className="dd-top-row dd-top-row-rich" key={i}>
          <span className="dd-top-rank">{i + 1}</span>
          <div className="dd-top-labelcol">
            <span className="dd-top-label" title={r.sub ?? r.label}>{r.label}</span>
            {r.sub && r.sub !== r.label && <span className="dd-top-sub">{r.sub}</span>}
          </div>
          <div className="dd-top-bar-wrap"><div className="dd-top-bar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="dd-top-val">{r.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

/** p50/p90/p95/p99 latency as bars scaled to p99, so the gap between typical and
 *  worst-case is visible at a glance rather than buried in four numbers. */
function LatencyPercentiles({ data }: { data: LatencyBreakdown }) {
  const rows = [
    { label: "p50", value: data.p50, tone: "var(--green)" },
    { label: "p90", value: data.p90, tone: "var(--blue)" },
    { label: "p95", value: data.p95, tone: "var(--warn)" },
    { label: "p99", value: data.p99, tone: "var(--red)" },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="dd-lat">
      <div className="dd-lat-headline">
        <span className="dd-lat-big">{Math.round(data.p95)}<span className="dd-bignum-unit"> ms</span></span>
        <span className="dd-lat-sub">p95 · avg {Math.round(data.avg)} ms</span>
      </div>
      <div className="dd-lat-rows">
        {rows.map((r) => (
          <div className="dd-lat-row" key={r.label}>
            <span className="dd-lat-label">{r.label}</span>
            <div className="dd-lat-bar-wrap"><div className="dd-lat-bar" style={{ width: `${(r.value / max) * 100}%`, background: r.tone }} /></div>
            <span className="dd-lat-val">{Math.round(r.value)} ms</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Categorical palette, ordered so neighbouring slices never share a hue family.
 * `--teal` (not `--acc`) because the accent follows the topic and could collide with
 * `--green`, which previously made slices 1 and 5 read as the same colour.
 */
const DONUT_PALETTE = [
  "var(--teal)", "var(--blue)", "var(--warn)", "var(--purple)",
  "var(--red)", "#22c8e0", "#d957d4", "var(--green)",
];

/** Shrinks the donut's centre label so a long value (e.g. "62.1 GB") fits inside
 *  the ring instead of spilling behind it; short values keep the full size.
 *  Inner hole is ~60 SVG units wide, mono glyphs ~0.62em; capped at the design 18. */
function donutCenterFontSize(text: string): number {
  return Math.max(10, Math.min(18, 60 / (text.length * 0.62)));
}

/**
 * Donut chart paired with a linked legend. Hovering either a slice or a legend row
 * highlights both and swaps the centre to that slice's share; at rest the centre
 * shows the total. The legend uses the width a lone donut left empty, and means the
 * values are readable without hovering at all.
 */
function DonutChart({ rows, valueFormatter }: { rows: Portion[]; valueFormatter?: (v: number) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const r = 42;
  const c = 2 * Math.PI * r;
  // A hairline gap between slices reads as separate wedges rather than one ring.
  const GAP = 1.2;
  const fmt = valueFormatter ?? ((v: number) => v.toLocaleString());
  const total = rows.reduce((s, d) => s + d.value, 0) || 1;
  const slices = rows.map((d, i) => {
    const dash = (d.value / total) * c;
    const prior = rows.slice(0, i).reduce((s, x) => s + (x.value / total) * c, 0);
    return { i, color: DONUT_PALETTE[i % DONUT_PALETTE.length], dash, offset: -prior };
  });
  const shown = active != null ? rows[active] : null;
  const centerText = shown ? `${Math.round(shown.pct)}%` : fmt(total);
  const top = rows.reduce((a, b) => (b.value > a.value ? b : a), rows[0] ?? { label: "—", value: 0, pct: 0 });

  return (
    <div className="dd-donut-widget">
    <div className="dd-donut-wrap">
      <div className="dd-donut">
        <svg viewBox="0 0 120 120" role="img" aria-label="distribution">
          <g transform="rotate(-90 60 60)">
            <circle cx="60" cy="60" r={r} fill="none" stroke="var(--surface2)" strokeWidth="15" />
            {slices.map((s) => (
              <circle
                key={s.i}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.i ? 19 : 15}
                strokeDasharray={`${Math.max(s.dash - GAP, 0.5)} ${c - Math.max(s.dash - GAP, 0.5)}`}
                strokeDashoffset={s.offset}
                strokeLinecap="round"
                style={{
                  opacity: active == null || active === s.i ? 1 : 0.25,
                  cursor: "pointer",
                  transition: "opacity .12s ease, stroke-width .12s ease",
                }}
                onMouseEnter={() => setActive(s.i)}
                onMouseLeave={() => setActive(null)}
              />
            ))}
          </g>
          <text x="60" y="57" className="dd-donut-num" style={{ fontSize: `${donutCenterFontSize(centerText)}px` }}>
            {centerText}
          </text>
          <text x="60" y="72" className="dd-donut-lab">{shown ? shown.label : "total"}</text>
        </svg>
      </div>
      <ul className="dd-donut-legend">
        {rows.map((row, i) => (
          <li
            key={row.label}
            className={`dd-dl-row${active === i ? " active" : ""}${active != null && active !== i ? " dim" : ""}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          >
            <span className="dd-dl-dot" style={{ background: DONUT_PALETTE[i % DONUT_PALETTE.length] }} />
            <span className="dd-dl-label" title={row.label}>{row.label}</span>
            <span className="dd-dl-pct">{Math.round(row.pct)}%</span>
            <span className="dd-dl-val">{fmt(row.value)}</span>
          </li>
        ))}
      </ul>
    </div>
      <div className="dd-donut-foot">
        <div className="dd-donut-foot-item">
          <span className="dd-donut-foot-num">{fmt(total)}</span>
          <span className="dd-donut-foot-lab">total</span>
        </div>
        <div className="dd-donut-foot-item">
          <span className="dd-donut-foot-num">{rows.length}</span>
          <span className="dd-donut-foot-lab">{rows.length === 1 ? "category" : "categories"}</span>
        </div>
        <div className="dd-donut-foot-item">
          <span className="dd-donut-foot-num">{Math.round(top.pct)}%</span>
          <span className="dd-donut-foot-lab" title={top.label}>top · {top.label}</span>
        </div>
      </div>
    </div>
  );
}

/** Cap a distribution to `maxN` rows, folding the tail into an "Others" bucket. */
function withOthers(rows: Portion[], maxN: number): Portion[] {
  if (rows.length <= maxN) return rows;
  const head = rows.slice(0, maxN - 1);
  const tail = rows.slice(maxN - 1);
  return [
    ...head,
    {
      label: "Others",
      value: tail.reduce((s, r) => s + r.value, 0),
      pct: tail.reduce((s, r) => s + r.pct, 0),
    },
  ];
}

function PortionList({ rows }: { rows: Portion[] }) {
  const max = Math.max(...rows.map((r) => r.pct), 1);
  return (
    <div className="dd-toplist">
      {rows.map((r, i) => {
        const color = DONUT_PALETTE[i % DONUT_PALETTE.length];
        return (
          <div className="dd-top-row" key={i}>
            <span className="dd-top-label">{r.label}</span>
            <div className="dd-top-bar-wrap"><div className="dd-top-bar-fill" style={{ width: `${(r.pct / max) * 100}%`, background: color }} /></div>
            <span className="dd-top-val">{Math.round(r.pct)}%</span>
          </div>
        );
      })}
    </div>
  );
}

/** A distribution widget shown as a donut or a list; both fold extras into "Others". */
function Distribution({
  rows,
  view,
  valueFormatter,
}: {
  rows: Portion[];
  view: "donut" | "list";
  valueFormatter?: (v: number) => string;
}) {
  const capped = withOthers(rows, 6);
  return view === "list" ? <PortionList rows={capped} /> : <DonutChart rows={capped} valueFormatter={valueFormatter} />;
}

function NewReturning({ rows }: { rows: Portion[] }) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  const fresh = rows.find((r) => r.label.toLowerCase().startsWith("new"));
  const back = rows.find((r) => r.label.toLowerCase().startsWith("return"));
  if (total === 0) {
    return <div className="dd-nr dd-nr-empty">No visitors in this window yet.</div>;
  }

  const returningPct = Math.round(back?.pct ?? 0);
  return (
    <div className="dd-nr">
      <div className="dd-nr-heads">
        <div className="dd-nr-total">
          <span className="dd-nr-num">{total.toLocaleString()}</span>
          <span className="dd-nr-lab">unique visitors</span>
        </div>
        {/* Loyalty is the reason to look at this widget at all — lead with it. */}
        <div className="dd-nr-total dd-nr-rate">
          <span className="dd-nr-num">{returningPct}%</span>
          <span className="dd-nr-lab">came back</span>
        </div>
      </div>
      <div className="dd-nr-bar">
        <div className="dd-nr-seg new" style={{ width: `${fresh?.pct ?? 0}%` }} />
        <div className="dd-nr-seg ret" style={{ width: `${back?.pct ?? 0}%` }} />
      </div>
      <div className="dd-nr-legend">
        <div className="dd-nr-leg">
          <span className="dd-nr-dot new" /> New
          <b>{Math.round(fresh?.pct ?? 0)}%</b>
          <span className="dd-nr-cnt">{(fresh?.value ?? 0).toLocaleString()}</span>
        </div>
        <div className="dd-nr-leg">
          <span className="dd-nr-dot ret" /> Returning
          <b>{returningPct}%</b>
          <span className="dd-nr-cnt">{(back?.value ?? 0).toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Busiest (day, hour) slot, or null when nothing has been recorded yet. */
function peakSlot(counts: number[][]): { day: number; hour: number; value: number } | null {
  let best: { day: number; hour: number; value: number } | null = null;
  for (let day = 0; day < counts.length; day += 1) {
    for (let hour = 0; hour < counts[day].length; hour += 1) {
      const value = counts[day][hour];
      if (value > 0 && (best === null || value > best.value)) best = { day, hour, value };
    }
  }
  return best;
}

function HeatmapView({ heatmap }: { heatmap: Heatmap }) {
  const counts = useMemo(() => heatmap.counts ?? [], [heatmap.counts]);
  const total = counts.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);
  const peak = peakSlot(counts);

  // Which hours the traffic actually lands in — the grid alone makes a reader count
  // columns to answer that.
  const busiestHour = useMemo(() => {
    const byHour = Array.from({ length: 24 }, (_, h) => counts.reduce((s, row) => s + (row[h] ?? 0), 0));
    const max = Math.max(...byHour, 0);
    return max > 0 ? { hour: byHour.indexOf(max), value: max } : null;
  }, [counts]);

  return (
    <div className="dd-heatmap-wrap">
      <div className="dd-heat-summary">
        {peak ? (
          <>
            <span className="dd-heat-stat">
              <b>{DAY_LABELS[peak.day]} {hourLabel(peak.hour)}</b> busiest slot · {peak.value.toLocaleString()} visits
            </span>
            {busiestHour && (
              <span className="dd-heat-stat dim">
                peak hour <b>{hourLabel(busiestHour.hour)}</b> · {total.toLocaleString()} visits total
              </span>
            )}
          </>
        ) : (
          <span className="dd-heat-stat dim">No visits recorded in this window yet.</span>
        )}
      </div>
      <div className="dd-heatmap">
        {heatmap.rows.map((row, r) => (
          <div className="dd-heat-row" key={r}>
            <span className="dd-heat-daylabel">{DAY_LABELS[r]}</span>
            <div className="dd-heat-cells">
              {row.map((level, h) => {
                const value = counts[r]?.[h] ?? 0;
                const isPeak = peak !== null && peak.day === r && peak.hour === h;
                return (
                  <div
                    className={`dd-heat-cell l${level}${isPeak ? " is-peak" : ""}`}
                    key={h}
                    title={`${DAY_LABELS[r]} ${hourLabel(h)} UTC — ${value.toLocaleString()} ${value === 1 ? "visit" : "visits"}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="dd-heat-hourlabels">{["00", "03", "06", "09", "12", "15", "18", "21"].map((h) => (<span key={h}>{h}</span>))}</div>
      <div className="dd-heat-legend">
        <span className="dd-heat-legend-lab">less</span>
        {[0, 1, 2, 3, 4].map((l) => (<span key={l} className={`dd-heat-legend-cell dd-heat-cell l${l}`} />))}
        <span className="dd-heat-legend-lab">more</span>
      </div>
    </div>
  );
}

function ContentTable({ rows }: { rows: ContentRow[] }) {
  return (
    <div className="dd-content-table">
      <div className="dd-content-head">
        <span style={{ width: 16, flexShrink: 0 }} />
        <span style={{ flex: 1 }}>page</span>
        <span style={{ width: 56, textAlign: "right", flexShrink: 0 }}>views</span>
        <span style={{ width: 56, textAlign: "right", flexShrink: 0 }}>avg. time</span>
        <span style={{ width: 60, textAlign: "right", flexShrink: 0 }}>trend</span>
      </div>
      {rows.map((row) => {
        const up = row.trend?.direction === "up";
        return (
          <div className="dd-content-row" key={row.path}>
            <span className="dd-content-rank">{row.rank}</span>
            <div className="dd-content-info"><div className="dd-content-title">{row.title}</div><div className="dd-content-path">{row.path}</div></div>
            <span className="dd-content-views">{row.views.toLocaleString()}</span>
            <span className="dd-content-time">{row.avg_time}</span>
            <span className={`dd-content-trend ${up ? "up" : "down"}`}>{row.trend ? `${up ? "▲" : "▼"} ${Math.round(row.trend.pct)}%` : "—"}</span>
          </div>
        );
      })}
    </div>
  );
}
