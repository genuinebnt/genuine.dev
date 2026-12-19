"use client";

import { useState, type CSSProperties } from "react";
import { adminPutAiFeatures, type AiFeature, type AiFeaturesView } from "../../../lib/admin/client";
import { MAX_GUEST_PER_HOUR, parseGuestPerHour } from "../../../lib/admin/aiSettings";
import { Switch } from "./controls";

/** Per-question limits the guests' helper runs under; fixed in code (`Audience::Guest.caps`), shown so they are not a surprise. */
const GUEST_STEPS = 4;
const GUEST_CENTS = 5;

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
  const [error, setError] = useState<string | null>(null);
  const [hourly, setHourly] = useState(String(features.guest_per_ip_per_hour));
  const parsed = parseGuestPerHour(hourly);

  async function save(next: AiFeaturesView) {
    onChange(next);
    setError(null);
    try {
      await adminPutAiFeatures(next);
    } catch {
      setError("not saved");
    }
  }

  const isOn = (feature: AiFeature) => features.features.some((f) => f.feature === feature && f.on);
  const setSwitch = (feature: AiFeature, on: boolean) =>
    void save({ ...features, features: features.features.map((f) => (f.feature === feature ? { ...f, on } : f)) });

  function commitHourly() {
    if (parsed !== null && parsed !== features.guest_per_ip_per_hour) void save({ ...features, guest_per_ip_per_hour: parsed });
  }

  return (
    <section className="ly-pn set-pn" aria-label="Audiences">
      <h5 className="ly-pnh">
        <span>Who the assistant is on for</span>
        {error && <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>{error}</span>}
      </h5>
      <div>
        <div className="set-row">
          <div>
            <b>You (admin)</b>
            <small>The writing and site assistant: runs, proposals, library. Only you can change anything.</small>
          </div>
          <Switch on={isOn("agent")} label="Assistant for you" onChange={(on) => setSwitch("agent", on)} />
        </div>
        <div className="set-row">
          <div>
            <b>Guests</b>
            <small>A helper on the public site. Read-only, published posts only, no memory. Public, so it stays off until you switch it on.</small>
          </div>
          <Switch on={isOn("companion")} label="Helper for guests" onChange={(on) => setSwitch("companion", on)} />
        </div>
      </div>
      <div className="k-g2">
        <div className="k-fld">
          <label htmlFor="guest-hourly">Questions per hour, per visitor</label>
          <input
            id="guest-hourly"
            className={`k-inp mono${parsed === null ? " err" : ""}`}
            inputMode="numeric"
            value={hourly}
            onChange={(e) => setHourly(e.target.value)}
            onBlur={commitHourly}
            onKeyDown={(e) => e.key === "Enter" && commitHourly()}
          />
          <span className={`k-help${parsed === null ? " err" : ""}`}>
            {parsed === null
              ? `Enter a whole number from 1 to ${MAX_GUEST_PER_HOUR}.`
              : `Each answer is at most ${GUEST_STEPS} steps and ${GUEST_CENTS}¢, and counts against the monthly cap. These two are fixed, and a guest can never be given a tool that writes.`}
          </span>
        </div>
      </div>
    </section>
  );
}
