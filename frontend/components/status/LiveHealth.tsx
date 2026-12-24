"use client";

import { useEffect, useState } from "react";
import {
  HEALTH_BEAT_MS, SITE_REFRESH_EVERY, formatMs, healthTone, readApiHealth, readSiteLatency,
  type HealthReading,
} from "../../lib/liveHealth";

type Row = { layer: keyof HealthReading; label: string };
const ROWS: Row[] = [
  { layer: "site", label: "Site" },
  { layer: "api", label: "API" },
  { layer: "database", label: "Database" },
];

/** Live health (M257): Site, API and Database answer times, the dot beating once for each fresh reading as on Analytics (M241). */
export function LiveHealth({ siteMs }: { siteMs: number | null }) {
  const [reading, setReading] = useState<HealthReading | null>(null);
  const [site, setSite] = useState<number | null>(siteMs);
  const [reachable, setReachable] = useState(true);
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    let alive = true;
    let tick = 0;
    async function poll() {
      if (document.visibilityState === "hidden") return;
      const api = await readApiHealth();
      // The probe only changes about once a minute, so the heavier history call runs every few beats;
      // the first reading already came with the page.
      const refreshSite = tick > 0 && tick % SITE_REFRESH_EVERY === 0;
      tick += 1;
      if (refreshSite) {
        const fresh = await readSiteLatency();
        if (alive) setSite(fresh);
      }
      if (!alive) return;
      setReachable(api !== null);
      if (api) {
        setReading((previous) => ({ site: previous?.site ?? null, ...api }));
        setBeat((count) => count + 1);
      }
    }
    void poll();
    const timer = window.setInterval(poll, HEALTH_BEAT_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <section className="ly-pn" aria-label="Live health">
      <h5 className="ly-pnh">
        <span>Live health</span>
        <span className="ax-leg">{reachable ? `every ${HEALTH_BEAT_MS / 1000} s` : "not answering"}</span>
      </h5>
      <div className="su-hl" role="list">
        {ROWS.filter(({ layer }) => layer !== "site" || site !== null).map(({ layer, label }) => {
          const ms = layer === "site" ? site : reading ? reading[layer] : null;
          const tone = reachable ? healthTone(layer, ms) : "none";
          return (
            <div key={layer} className="su-hlr" role="listitem" data-tone={tone}>
              <i key={`${layer}-${beat}`} className={tone === "ok" || tone === "slow" ? "beat" : undefined} aria-hidden />
              <span>{label}</span>
              <b>{reading || layer === "site" ? formatMs(ms) : "…"}</b>
            </div>
          );
        })}
      </div>
    </section>
  );
}
