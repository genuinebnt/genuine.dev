"use client";

import { areaProps } from "@/lib/fieldKinds";
import { isChanged } from "../../../lib/admin/settingsDraft";
import { MAINTENANCE_LIMIT, previewMaintenance, type Maintenance } from "../../../lib/maintenance";
import { endToField, fieldToEnd } from "../../../lib/siteNotice";
import { DateTimeField } from "../../ui/DateTimeField";
import SettingField from "./SettingField";
import { Switch } from "./controls";

/** Closes the site to readers and says what they are shown meanwhile. */
export default function MaintenancePanel({ saved, draft, onChange }: { saved: Maintenance; draft: Maintenance; onChange: (change: Partial<Maintenance>) => void }) {
  const field = (key: keyof Maintenance) => ({ changed: isChanged(saved, draft, key), onReset: () => onChange({ [key]: saved[key] }) });
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Maintenance</span>
      </h5>
      <SettingField
        id="maintenance-closed"
        label="Close the site for maintenance"
        help="Readers get the maintenance page. You stay signed in and see the site as usual."
        {...field("closed")}
      >
        <Switch on={draft.closed} label="Close the site for maintenance" onChange={(closed) => onChange({ closed })} />
      </SettingField>
      <SettingField
        id="maintenance-message"
        label="What it says"
        help={`${draft.message.length} of ${MAINTENANCE_LIMIT} characters. Plain text.`}
        wide
        {...field("message")}
      >
        <textarea
          {...areaProps("text")}
          className="k-inp set-area"
          rows={2}
          maxLength={MAINTENANCE_LIMIT}
          aria-label="What the maintenance page says"
          placeholder="Moving to a bigger server. Nothing is lost."
          value={draft.message}
          onChange={(event) => onChange({ message: event.target.value })}
        />
      </SettingField>
      <SettingField id="maintenance-opens" label="Open again at" help="The page shows this time, and the site opens by itself then." {...field("opens_at")}>
        <span className="set-inline">
          <DateTimeField ariaLabel="Open the site again at" example="14:30" value={endToField(draft.opens_at)} onChange={(value) => onChange({ opens_at: fieldToEnd(value) })} />
          {draft.opens_at !== null && (
            <button type="button" className="k-btn" onClick={() => onChange({ opens_at: null })}>
              Open it myself
            </button>
          )}
        </span>
      </SettingField>
      <SettingField id="maintenance-preview" label="How it looks" help="Opens the page in a new tab. Nothing changes for readers.">
        <button type="button" className="k-btn" onClick={() => previewMaintenance(draft)}>
          Preview the page
        </button>
      </SettingField>
    </section>
  );
}
