"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { adminPutAiFeatures, type AiFeature, type AiFeaturesView } from "../../../lib/admin/client";
import { MAX_GUEST_PER_HOUR, parseGuestPerHour, parseWholeIn } from "../../../lib/admin/aiSettings";
import SettingField from "./SettingField";
import { Switch } from "./controls";

/** Per-question limits the guests' helper runs under; fixed in code (`Audience::Guest.caps`), shown so they are not a surprise. */
const GUEST_STEPS = 4;
const GUEST_CENTS = 5;
const NOT_SAVED = "Not saved. Try again.";

type Audience = Extract<AiFeature, "agent" | "companion">;

/**
 * Who the assistant is on for (board: Agent, "Settings · AI · Audiences"). The two rows are the same switches
 * as "Where AI shows up" (the assistant and the reading companion), so the two panels cannot disagree.
 */
export function AudiencesPanel({
  features,
  onChange,
}: {
  features: AiFeaturesView;
  onChange: (next: AiFeaturesView) => void;
}) {
  const [failed, setFailed] = useState<Audience | "hourly" | "share" | null>(null);
  const [hourly, setHourly] = useState(String(features.guest_per_ip_per_hour));
  const parsed = parseGuestPerHour(hourly);
  const [share, setShare] = useState(String(features.guest_monthly_percent));
  const percent = parseWholeIn(share, 1, 100);
  const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  // These switches are the AI page's own, so they save as they flip instead of waiting on the save bar.
  async function save(next: AiFeaturesView, field: NonNullable<typeof failed>) {
    onChange(next);
    setFailed(null);
    try {
      await adminPutAiFeatures(next);
    } catch {
      setFailed(field);
    }
  }

  const isOn = (feature: AiFeature) => features.features.some((f) => f.feature === feature && f.on);
  const setSwitch = (feature: Audience, on: boolean) =>
    void save({ ...features, features: features.features.map((f) => (f.feature === feature ? { ...f, on } : f)) }, feature);

  function commitHourly() {
    if (parsed !== null && parsed !== features.guest_per_ip_per_hour) void save({ ...features, guest_per_ip_per_hour: parsed }, "hourly");
  }

  function commitShare() {
    if (percent !== null && percent !== features.guest_monthly_percent) void save({ ...features, guest_monthly_percent: percent }, "share");
  }

  return (
    <section className="ly-pn set-pn" aria-label="Audiences">
      <h5 className="ly-pnh">
        <span>Who the assistant is on for</span>
      </h5>
      <SettingField
        id="audience-admin"
        label="You (admin)"
        help="The writing and site assistant: runs, proposals, library. Only you can change anything."
        error={failed === "agent" ? NOT_SAVED : null}
      >
        <Switch on={isOn("agent")} label="Assistant for you" onChange={(on) => setSwitch("agent", on)} />
      </SettingField>
      <SettingField
        id="audience-guests"
        label="Guests"
        help="A helper on the public site. Read-only, published posts only, no memory. Public, so it stays off until you switch it on."
        error={failed === "companion" ? NOT_SAVED : null}
      >
        <Switch on={isOn("companion")} label="Helper for guests" onChange={(on) => setSwitch("companion", on)} />
      </SettingField>
      <SettingField
        id="guest-hourly"
        label="Questions per hour, per visitor"
        labelFor="guest-hourly-input"
        help={`Each answer is at most ${GUEST_STEPS} steps and ${GUEST_CENTS}¢, and counts against the monthly cap. These two are fixed, and a guest can never be given a tool that writes.`}
        error={parsed === null ? `Enter a whole number from 1 to ${MAX_GUEST_PER_HOUR}.` : failed === "hourly" ? NOT_SAVED : null}
      >
        <input {...fieldProps("number")}
          id="guest-hourly-input"
          className={`k-inp mono${parsed === null ? " err" : ""}`}
          style={{ width: 88 }}
          value={hourly}
          onChange={(e) => setHourly(e.target.value)}
          onBlur={commitHourly}
          onKeyDown={(e) => e.key === "Enter" && commitHourly()}
        />
      </SettingField>
      <SettingField
        id="guest-share"
        label="Readers’ share of the monthly cap, %"
        labelFor="guest-share-input"
        help={`Up to ${dollars((features.monthly_cap_cents * (percent ?? features.guest_monthly_percent)) / 100)} of the ${dollars(features.monthly_cap_cents)} cap. When it is used up their helper rests until next month and yours goes on. A question already answered costs nothing again.`}
        error={percent === null ? "Enter a whole number from 1 to 100." : failed === "share" ? NOT_SAVED : null}
      >
        <input {...fieldProps("number")}
          id="guest-share-input"
          className={`k-inp mono${percent === null ? " err" : ""}`}
          style={{ width: 88 }}
          value={share}
          onChange={(e) => setShare(e.target.value)}
          onBlur={commitShare}
          onKeyDown={(e) => e.key === "Enter" && commitShare()}
        />
      </SettingField>
    </section>
  );
}
