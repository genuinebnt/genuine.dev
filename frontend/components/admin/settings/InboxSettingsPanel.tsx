"use client";

import { useEffect, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { failureReason } from "../../../lib/admin/client";
import { adminInboxSettings, adminPutInboxSettings, readCap, type InboxSettings } from "../../../lib/admin/inboxSettings";
import { Switch } from "./controls";
import SettingField from "./SettingField";
import ErrorNote from "../../ui/ErrorNote";

/**
 * What may leave suggestions in the Assistant inbox (board A12): the owner's routines, outside clients, publishing, and how
 * many may wait.
 * A switch saves at once; the number saves when the field is left.
 */
export function InboxSettingsPanel() {
  const [saved, setSaved] = useState<InboxSettings | null>(null);
  const [cap, setCap] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    adminInboxSettings()
      .then((settings) => {
        setSaved(settings);
        setCap(String(settings.cap));
      })
      .catch(() => setFailure("The inbox settings couldn't be loaded."));
  }, []);

  async function save(next: InboxSettings) {
    setFailure(null);
    try {
      const stored = await adminPutInboxSettings(next);
      setSaved(stored);
      setCap(String(stored.cap));
    } catch (error) {
      setFailure(failureReason(error, "That couldn't be saved."));
    }
  }

  function leaveCap() {
    if (!saved) return;
    const read = readCap(cap);
    if (!read.ok) return setProblem(read.problem);
    setProblem(null);
    if (read.value !== saved.cap) void save({ ...saved, cap: read.value });
  }

  if (!saved) {
    return failure ? (
      <ErrorNote>
        {failure}
      </ErrorNote>
    ) : null;
  }
  return (
    <section className="ly-pn set-pn" aria-label="Suggestions in the inbox">
      <h5 className="ly-pnh">
        <span>Suggestions in the inbox</span>
      </h5>
      <SettingField id="inbox-routines" label="From your routines" help="A saved routine may leave a suggested change in the Assistant inbox instead of waiting for a card.">
        <Switch on={saved.routines} label="Suggestions from routines" onChange={(routines) => void save({ ...saved, routines })}>
          {saved.routines ? "On" : "Off"}
        </Switch>
      </SettingField>
      <SettingField id="inbox-outside" label="From outside clients" help="Claude Desktop or another MCP client with one of your tokens may leave a suggestion. It can never change a post itself.">
        <Switch on={saved.outside} label="Suggestions from outside clients" onChange={(outside) => void save({ ...saved, outside })}>
          {saved.outside ? "On" : "Off"}
        </Switch>
      </SettingField>
      <SettingField id="inbox-publishing" label="When you publish" help="Publishing a post may leave suggested links between it and your other posts: a title or term named without a link. No model is used.">
        <Switch on={saved.publishing} label="Link suggestions on publish" onChange={(publishing) => void save({ ...saved, publishing })}>
          {saved.publishing ? "On" : "Off"}
        </Switch>
      </SettingField>
      <SettingField id="inbox-cap" label="Most waiting at once" labelFor="inbox-cap-input" error={problem ?? undefined} help="Past this, a routine or client is told the inbox is full until you answer some.">
        <input {...fieldProps("number")} id="inbox-cap-input" className="k-inp mono" value={cap} onChange={(event) => setCap(event.target.value)} onBlur={leaveCap} />
      </SettingField>
      {failure && (
        <ErrorNote>
          {failure}
        </ErrorNote>
      )}
    </section>
  );
}
