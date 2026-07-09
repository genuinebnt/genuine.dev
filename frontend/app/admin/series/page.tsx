"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminList, getToken, type AdminItem } from "../../../lib/auth";
import { adminMetadata, postSeries } from "../../../lib/metadata";
import { PageHeader } from "../../../components/ui/PageHeader";
import AdminLogout from "../../../components/AdminLogout";

type Part = { slug: string; title: string; part: number; status: string };
type SeriesGroup = { name: string; parts: Part[]; max: number; gaps: number[]; dupes: number[] };

export default function AdminSeriesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<AdminItem[] | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    adminList()
      .then(setRows)
      .catch(() => router.push("/admin/login"));
  }, [router]);

  const groups = useMemo<SeriesGroup[]>(() => {
    if (!rows) return [];
    const map = new Map<string, Part[]>();
    rows.forEach((r) => {
      const s = postSeries(adminMetadata(r));
      if (!s) return;
      const arr = map.get(s.name) ?? [];
      arr.push({ slug: r.slug, title: r.title, part: s.part, status: r.status });
      map.set(s.name, arr);
    });
    return [...map.entries()]
      .map(([name, parts]) => {
        parts.sort((a, b) => a.part - b.part);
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
        return { name, parts, max, gaps, dupes };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Admin"
        title={`Series${groups.length ? ` · ${groups.length}` : ""}`}
        action={
          <div className="admin-toolbar">
            <Link className="btn ghost" href="/admin">
              ← Content
            </Link>
            <AdminLogout />
          </div>
        }
      />

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : groups.length === 0 ? (
        <p className="muted" style={{ fontFamily: "var(--mono)", fontSize: "12px" }}>
          No series yet — set a series name + part in the editor to start one.
        </p>
      ) : (
        <div className="series-mod-list">
          {groups.map((g) => {
            const hasIssue = g.gaps.length > 0 || g.dupes.length > 0;
            return (
            <div key={g.name} className={`series-mod${hasIssue ? " has-issue" : ""}`}>
              <div className="series-mod-head">
                <span className="series-mod-name">{g.name}</span>
                <span className="series-mod-count">{g.parts.length}/{g.max} parts</span>
                <span className="series-mod-spacer" />
                {g.gaps.length > 0 && (
                  <span className="series-mod-warn">missing {g.gaps.join(", ")}</span>
                )}
                {g.dupes.length > 0 && (
                  <span className="series-mod-warn">duplicate {[...new Set(g.dupes)].join(", ")}</span>
                )}
                {!hasIssue && <span className="series-mod-ok">complete</span>}
              </div>
              <div className="series-mod-parts">
                {g.parts.map((p) => (
                  <Link key={p.slug} href={`/admin/edit/${p.slug}`} className="series-mod-part">
                    <span className="series-mod-num">{p.part}</span>
                    <span className="series-mod-title">{p.title}</span>
                    <span className={`series-mod-status s-${p.status}`}>{p.status}</span>
                  </Link>
                ))}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
