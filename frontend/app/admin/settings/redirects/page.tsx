"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useCallback, useEffect, useState } from "react";
import BulkEditWithAi from "../../../../components/admin/editAi/BulkEditWithAi";
import { Checkbox } from "@/components/ui/Checkbox";
import InlineEdit from "../../../../components/admin/settings/InlineEdit";
import MissingPagesPanel from "../../../../components/admin/settings/MissingPagesPanel";
import SettingField from "../../../../components/admin/settings/SettingField";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingsList, { SettingsRow, type ListSort } from "../../../../components/admin/settings/SettingsList";
import IconButton from "../../../../components/ui/IconButton";
import { failureReason } from "../../../../lib/admin/client";
import { adminDeleteRedirect, adminRedirects, adminSaveRedirect, type RedirectRow } from "../../../../lib/contentTools";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import CloseIcon from "../../../../components/ui/CloseIcon";
import { plural } from "../../../../lib/plural";

const RULE_SORTS: ListSort<RedirectRow>[] = [
  { id: "from", label: "By address", compare: (a, b) => a.from.localeCompare(b.from) },
  { id: "kind", label: "By kind", compare: (a, b) => a.kind.localeCompare(b.kind) || a.from.localeCompare(b.from) },
];

/** Settings → Redirects (docs/redesign `ContentTools`): the rules renames wrote, and the owner's own. */
export default function RedirectSettingsPage() {
  const confirm = useConfirm();
  const [rules, setRules] = useState<RedirectRow[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);

  const load = useCallback(() => {
    adminRedirects().then(
      (next) => {
        setRules(next);
        setLoadError(null);
      },
      (err) => setLoadError(failureReason(err, "Try again in a moment.")),
    );
  }, []);
  useEffect(load, [load]);
  useSiteChanges(["redirects"], load);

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

  async function retarget(rule: RedirectRow, next: string) {
    setError(null);
    try {
      await adminSaveRedirect(rule.from, next);
      load();
    } catch (e) {
      setError(failureReason(e, "That redirect wasn't saved."));
    }
  }

  async function retargetAccepted(saves: { id: string; changes: Record<string, string> }[]) {
    for (const { id, changes } of saves) await adminSaveRedirect(id, changes.to);
    load();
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
      <MissingPagesPanel onRedirected={load} />
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Redirects</span>
          {rules && <span className="k-pill c k-st-pub">{plural(rules.length, "rule")}</span>}
        </h5>
        {aiOpen && picked.length > 0 && rules && (
          <BulkEditWithAi
            kind="redirect"
            items={rules.filter((rule) => picked.includes(rule.from)).map((rule) => ({ id: rule.from, label: rule.from, values: { to: rule.to } }))}
            onSave={retargetAccepted}
            onClose={() => setAiOpen(false)}
          />
        )}
        <SettingsList
          items={rules}
          rowKey={(rule) => rule.from}
          haystack={(rule) => `${rule.from} ${rule.to} ${rule.kind}`}
          noun="redirects"
          failed={loadError}
          onRetry={load}
          sorts={RULE_SORTS}
          empty={{ title: "No redirects yet", text: "When you change a post's address, the old one can point here." }}
          actions={
            picked.length > 0 && (
              <button type="button" className="set-btn" aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
                ✦ Edit {picked.length} with AI
              </button>
            )
          }
        >
          {(rule) => (
            <SettingsRow
              meta={
                <>
                  <span className={`k-pill c ${rule.kind === "rename" ? "k-st-draft" : "k-st-pub"}`}>{rule.kind}</span>
                  <IconButton size="sm" label={`Remove the redirect from ${rule.from}`} onClick={() => void remove(rule)}>
                    <CloseIcon />
                  </IconButton>
                </>
              }
            >
              <Checkbox checked={picked.includes(rule.from)} onChange={(on) => setPicked((all) => (on ? [...all, rule.from] : all.filter((from) => from !== rule.from)))}>
                <span className="k-spoken">Select the redirect from {rule.from}</span>
              </Checkbox>
              <span className="set-name mono">{rule.from}</span>
              <span aria-hidden="true">→</span>
              <InlineEdit value={rule.to} label={`the target of ${rule.from}`} onCommit={(next) => void retarget(rule, next)} />
            </SettingsRow>
          )}
        </SettingsList>

        <div className="k-lab">Add a redirect</div>
        <SettingField id="redirect-from" label="From" labelFor="redirect-from-input" wide>
          <input {...fieldProps("code")} id="redirect-from-input" className="k-inp mono" placeholder="/writing/old-name" value={from} onChange={(e) => setFrom(e.target.value)} />
        </SettingField>
        <SettingField id="redirect-to" label="To" labelFor="redirect-to-input" wide error={error}>
          <input {...fieldProps("code")} id="redirect-to-input" className="k-inp mono" placeholder="/writing/new-name" value={to} onChange={(e) => setTo(e.target.value)} />
        </SettingField>
        <div className="ct-acts">
          <button type="button" className="set-btn p" disabled={saving || !from.trim() || !to.trim()} onClick={() => void add()}>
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
