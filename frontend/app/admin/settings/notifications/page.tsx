"use client";

import { fieldProps } from "@/lib/fieldKinds";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Segmented } from "../../../../components/admin/settings/controls";
import { isChanged } from "../../../../lib/admin/settingsDraft";
import { ALERT_EVENTS, DEFAULT_OWNER_ALERTS, fetchOwnerAlerts, saveOwnerAlerts, usesEmail, type Channel, type OwnerAlerts } from "../../../../lib/ownerAlerts";

const CHANNELS: { value: Channel; label: string }[] = [
  { value: "tray", label: "Tray" },
  { value: "email", label: "Email" },
  { value: "digest", label: "Weekly" },
  { value: "off", label: "Off" },
];

async function saveTrimmed(alerts: OwnerAlerts): Promise<OwnerAlerts> {
  const kept = { ...alerts, email: alerts.email?.trim() || null };
  await saveOwnerAlerts(kept);
  return kept;
}

/** Settings → Notifications (docs/redesign board 27, M208): which events reach you, and where. */
export default function NotificationsSettingsPage() {
  const { saved, draft: alerts, setDraft: setAlerts, reload } = useSettingsForm({ initial: DEFAULT_OWNER_ALERTS, load: fetchOwnerAlerts, save: saveTrimmed });

  const needsAddress = usesEmail(alerts) && !alerts.email?.trim();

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
