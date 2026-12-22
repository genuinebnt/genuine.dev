"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Select } from "@/components/ui/Select";
import { useLoadError } from "@/hooks/useLoadError";
import { useSiteChanges } from "@/hooks/useSiteChanges";
import { failureReason } from "@/lib/admin/client";
import { adminIgnoreMissingPage, adminMissingPages, matchesFilledIn, type MissingPage, type MissingPages } from "@/lib/admin/missingPages";
import { adminDeleteRedirect, adminSaveRedirect } from "@/lib/contentTools";
import { showToast, showUndoToast } from "@/lib/toast";
import LoadError from "../LoadError";

const COLUMNS = { "--cols": "minmax(0, 1fr) 72px 112px minmax(0, 1.2fr) 122px" } as CSSProperties;

/**
 * Settings → Redirects → Missing pages (docs/redesign `AdminTools`, section 5): addresses readers open that nothing
 * answers, each with the page it most likely meant. `onRedirected` hears of every rule made or taken back here.
 */
export default function MissingPagesPanel({ onRedirected }: { onRedirected: () => void }) {
  const [found, setFound] = useState<MissingPages | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      adminMissingPages().then((pages) => {
        loaded();
        setFound(pages);
      }, failed),
    [failed, loaded],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useSiteChanges(["redirects", "documents"], load);
  const options = useMemo(() => found?.pages.map((page) => ({ value: page.path, label: page.title })) ?? [], [found]);

  const targetOf = (page: MissingPage) => picked[page.path] ?? page.suggestion ?? "";
  const refresh = async () => {
    await load();
    onRedirected();
  };

  const redirect = async (pages: MissingPage[]) => {
    setBusy(true);
    const saved: string[] = [];
    try {
      for (const page of pages) {
        await adminSaveRedirect(page.path, targetOf(page));
        saved.push(page.path);
      }
    } catch (error) {
      showToast({ tone: "error", text: "That redirect wasn't saved", detail: failureReason(error, "Try again.") });
    }
    if (saved.length > 0) {
      showUndoToast(saved.length === 1 ? `${saved[0]} now leads somewhere` : `${saved.length} addresses now lead somewhere`, async () => {
        for (const path of saved) await adminDeleteRedirect(path);
        await refresh();
      });
    }
    await refresh();
    setBusy(false);
  };

  const ignore = async (page: MissingPage) => {
    setBusy(true);
    try {
      await adminIgnoreMissingPage(page.path, true);
      showUndoToast(`${page.path} is hidden for good`, async () => {
        await adminIgnoreMissingPage(page.path, false);
        await load();
      });
      await load();
    } catch (error) {
      showToast({ tone: "error", text: "That address wasn't hidden", detail: failureReason(error, "Try again.") });
    }
    setBusy(false);
  };

  if (!found && !loadError) return null;
  const missing = found?.missing ?? [];
  const matched = missing.filter((page) => page.suggestion);
  const summary = matchesFilledIn(missing);
  return (
    <section id="missing-pages" className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Missing pages</span>
        {found && <span>last {found.days} days</span>}
      </h5>
      {!found ? (
        <LoadError title="The missing pages could not be loaded" reason={loadError ?? ""} onRetry={() => void load()} />
      ) : missing.length === 0 ? (
        <span className="k-help">Every address readers opened more than once led to a page.</span>
      ) : (
        <div className="ad-list">
          <div className="ad-row wide h" style={COLUMNS}>
            <span>Address</span>
            <span>Opened</span>
            <span>Mostly from</span>
            <span>Point it to</span>
            <span />
          </div>
          {missing.map((page) => (
            <div key={page.path} className="ad-row wide" style={COLUMNS}>
              <b className="mono">{page.path}</b>
              <span className="n" data-label="Opened">{page.views} times</span>
              <span className="n ad-cut" data-label="Mostly from">{page.from ?? "no referrer"}</span>
              <Select
                value={targetOf(page)}
                options={options}
                onChange={(path) => setPicked((all) => ({ ...all, [page.path]: path }))}
                ariaLabel={`Point ${page.path} to`}
                placeholder="Pick a page…"
                searchable
              />
              <span className="r">
                <button type="button" className="k-btn xs go" disabled={busy || !targetOf(page)} onClick={() => void redirect([page])} aria-label={`Save the redirect from ${page.path}`}>
                  Save
                </button>
                <button type="button" className="k-btn xs" disabled={busy} onClick={() => void ignore(page)} aria-label={`Ignore ${page.path}`}>
                  Ignore
                </button>
              </span>
            </div>
          ))}
          {summary && (
            <div className="ad-sum">
              <span>{summary}</span>
              {matched.length > 1 && (
                <button type="button" className="k-btn xs" disabled={busy} onClick={() => void redirect(matched)}>
                  {matched.length === 2 ? "Save both matches" : `Save all ${matched.length} matches`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
