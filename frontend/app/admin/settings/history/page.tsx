"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsList, { SettingsRow } from "../../../../components/admin/settings/SettingsList";
import { failureReason } from "../../../../lib/admin/client";
import { getSettingsHistory, undoSettingsChange } from "../../../../lib/admin/contentSafety";
import { relativeTime } from "../../../../lib/library";
import { describeChange, SETTING_LABEL, SETTING_PAGE, type SettingsChange } from "../../../../lib/settingsHistory";
import { showToast } from "../../../../lib/toast";

/** Settings → Settings history (docs/redesign board 27, M218): recent changes to the owner's settings, Undo on the newest per setting. */
export default function SettingsHistoryPage() {
  const [changes, setChanges] = useState<SettingsChange[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(() => {
    getSettingsHistory().then(
      (rows) => {
        setNow(new Date());
        setChanges(rows);
      },
      () => setError("Couldn't load the history."),
    );
  }, []);
  useEffect(load, [load]);

  async function undo(change: SettingsChange) {
    setUndoing(change.id);
    try {
      await undoSettingsChange(change.id);
      showToast({ text: `${SETTING_LABEL[change.key] ?? change.key} is back to how it was` });
      load();
    } catch (err) {
      showToast({ text: failureReason(err, "Not undone. Nothing changed.") });
    } finally {
      setUndoing(null);
    }
  }

  return (
    <SettingsFrame section="history">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Recent changes</span>
          {error && <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>{error}</span>}
        </h5>
        <SettingsList
          items={changes}
          rowKey={(change) => change.id}
          haystack={(change) => `${SETTING_LABEL[change.key] ?? change.key} ${describeChange(change.before, change.after).join(" ")}`}
          noun="changes"
          empty={{ title: "Nothing changed yet", text: "Each save on a settings page is listed here, newest first, with what it replaced." }}
        >
          {(change) => {
            const label = SETTING_LABEL[change.key] ?? change.key;
            const page = SETTING_PAGE[change.key];
            return (
              <SettingsRow
                className="hist"
                meta={
                  <>
                    <span className="set-sub">{relativeTime(change.changed_at, now)}</span>
                    <span className="k-pill c k-st-pub">{change.actor}</span>
                    {change.undoable && (
                      <button type="button" className="set-btn" disabled={undoing === change.id} onClick={() => void undo(change)}>
                        {undoing === change.id ? "Undoing…" : "Undo"}
                      </button>
                    )}
                  </>
                }
              >
                <span className="set-hist">
                  <span className="set-name">{page ? <Link href={`/admin/settings/${page}`}>{label}</Link> : label}</span>
                  <span className="set-sub">{describeChange(change.before, change.after).join(" · ")}</span>
                </span>
              </SettingsRow>
            );
          }}
        </SettingsList>
        <span className="k-help">
          Undo is offered on the newest change to each setting, so it never throws away a later one. Passwords, tokens and AI keys are never kept here.
        </span>
      </section>
    </SettingsFrame>
  );
}
