"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { failureReason } from "../../../../lib/admin/client";
import { adminDeleteRedirect, adminRedirects, adminSaveRedirect, type RedirectRow } from "../../../../lib/contentTools";

/** Settings → Redirects (docs/redesign `ContentTools`): the rules renames wrote, and the owner's own. */
export default function RedirectSettingsPage() {
  const confirm = useConfirm();
  const [rules, setRules] = useState<RedirectRow[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    adminRedirects().then(setRules, () => setError("Couldn't load redirects."));
  }, []);
  useEffect(load, [load]);

  async function add() {
    setSaving(true);
    setError(null);
    try {
      await adminSaveRedirect(from, to);
      setFrom("");
      setTo("");
      load();
    } catch (e) {
      setError(failureReason(e, "That redirect wasn't saved."));
    } finally {
      setSaving(false);
    }
  }

  async function remove(rule: RedirectRow) {
    const ok = await confirm({
      title: `Remove the redirect from ${rule.from}?`,
      body: "Anyone with the old address will get a not-found page.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await adminDeleteRedirect(rule.from);
      load();
    } catch (e) {
      setError(failureReason(e, "Couldn't remove it."));
    }
  }

  return (
    <SettingsFrame section="redirects">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Redirects</span>
          <span className="k-pill c k-st-pub">{rules ? `${rules.length} ${rules.length === 1 ? "rule" : "rules"}` : "loading"}</span>
        </h5>
        {rules && rules.length > 0 && (
          <div className="ct-red head">
            <span>FROM</span>
            <span />
            <span>TO</span>
            <span>KIND</span>
            <span />
          </div>
        )}
        {rules?.map((rule) => (
          <div key={rule.from} className="ct-red">
            <span>{rule.from}</span>
            <span>→</span>
            <span>{rule.to}</span>
            <span className={`k-pill c ${rule.kind === "rename" ? "k-st-draft" : "k-st-pub"}`}>{rule.kind}</span>
            <button type="button" className="x" aria-label={`Remove the redirect from ${rule.from}`} onClick={() => void remove(rule)}>
              ✕
            </button>
          </div>
        ))}
        {rules && rules.length === 0 && <span className="k-help">No redirects yet. Renaming a post adds one for you.</span>}

        <div className="k-lab">Add a redirect</div>
        <div className="ct-pair">
          <div className="k-fld">
            <label htmlFor="redirect-from">From</label>
            <input id="redirect-from" className="k-inp mono" placeholder="/writing/old-name" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="k-fld">
            <label htmlFor="redirect-to">To</label>
            <input id="redirect-to" className="k-inp mono" placeholder="/writing/new-name" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        {error && <span className="k-help err">{error}</span>}
        <div className="ct-acts">
          <button type="button" className="k-btn go xs" disabled={saving || !from.trim() || !to.trim()} onClick={() => void add()}>
            Add redirect
          </button>
        </div>
        <span className="k-help">
          Readers get a permanent redirect. A rule that would loop back on itself is refused, and the old address never shows in search or Discover.
        </span>
      </section>
    </SettingsFrame>
  );
}
