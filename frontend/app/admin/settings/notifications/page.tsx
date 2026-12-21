"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import {
  ALERT_EVENTS,
  DEFAULT_OWNER_ALERTS,
  fetchOwnerAlerts,
  saveOwnerAlerts,
  usesEmail,
  type Channel,
  type OwnerAlerts,
} from "../../../../lib/ownerAlerts";

const CHANNELS: { value: Channel; label: string }[] = [
  { value: "tray", label: "Tray" },
  { value: "email", label: "Email" },
  { value: "digest", label: "Weekly" },
  { value: "off", label: "Off" },
];

/** Settings → Notifications (docs/redesign board 27, M208): which events reach you, and where. */
export default function NotificationsSettingsPage() {
  const [saved, setSaved] = useState<OwnerAlerts>(DEFAULT_OWNER_ALERTS);
  const [alerts, setAlerts] = useState<OwnerAlerts>(DEFAULT_OWNER_ALERTS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void fetchOwnerAlerts().then((value) => {
      setSaved(value);
      setAlerts(value);
    });
  }, []);
  useEffect(reload, [reload]);

  const needsAddress = usesEmail(alerts) && !alerts.email?.trim();

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const next = { ...alerts, email: alerts.email?.trim() || null };
      await saveOwnerAlerts(next);
      setSaved(next);
      setAlerts(next);
    } catch (failure) {
      setError(failureReason(failure, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, alerts),
    saving,
    error,
    onSave: save,
    onDiscard: () => setAlerts(saved),
  });

  return (
    <SettingsFrame section="notifications">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Which events reach you</span>
        </h5>
        {ALERT_EVENTS.map((event) => (
          <SettingField
            key={event.key}
            id={`alert-${event.key}`}
            label={event.label}
            help={event.help}
            changed={isChanged(saved, alerts, event.key)}
            onReset={() => setAlerts((current) => ({ ...current, [event.key]: saved[event.key] }))}
          >
            <Segmented
              label={event.label}
              value={alerts[event.key]}
              options={CHANNELS}
              onChange={(channel) => setAlerts((current) => ({ ...current, [event.key]: channel }))}
            />
          </SettingField>
        ))}
        <span className="k-help">
          Tray is the bell in the header. Email sends each one as it happens; Weekly gathers them into one email on Monday morning. Both also keep the item in the tray. Off stores nothing. A site that is down and a failed restore drill always reach the tray.
        </span>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Where email goes</span>
        </h5>
        <SettingField
          id="alert-email"
          label="Your address"
          labelFor="alert-email-input"
          help="Used only for the events set to Email or Weekly."
          wide
          error={needsAddress ? "Add an address, or change the events set to Email or Weekly." : null}
          changed={isChanged(saved, alerts, "email")}
          onReset={() => setAlerts((current) => ({ ...current, email: saved.email }))}
        >
          <input {...fieldProps("email")}
            id="alert-email-input"
            className="k-inp"
            type="email"
            value={alerts.email ?? ""}
            onChange={(e) => setAlerts((current) => ({ ...current, email: e.target.value }))}
          />
        </SettingField>
      </section>
      <ResetSection section="notifications" name="Notifications" onDone={reload} />
    </SettingsFrame>
  );
}
