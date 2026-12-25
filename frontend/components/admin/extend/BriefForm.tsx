"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import { adminCheckBrief, BRIEF_KEY, EMPTY_BRIEF, isJudged, KINDS, testsFromText, type Brief, type BriefReport } from "../../../lib/admin/extend";
import { fetchDeployOverview } from "../../../lib/admin/deploy";
import { Select } from "../../ui/Select";
import { PrepareDialog } from "./PrepareDialog";
import LineIcon from "../../ui/LineIcon";

const CHECK_DELAY_MS = 300;

function savedBrief(): Brief {
  try {
    return { ...EMPTY_BRIEF, ...(JSON.parse(localStorage.getItem(BRIEF_KEY) ?? "null") as Partial<Brief> | null) };
  } catch {
    return EMPTY_BRIEF;
  }
}

/**
 * A change brief (board A8, rung 7, plan §58.2): the one format for a code change. The checks run in the backend as code,
 * so what is shown here is what CI would also say; the draft stays in this browser until it is prepared or cleared.
 */
export function BriefForm() {
  const [brief, setBrief] = useState<Brief>(EMPTY_BRIEF);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [tests, setTests] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [report, setReport] = useState<BriefReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [repository, setRepository] = useState<string | null>(null);

  useEffect(() => {
    const saved = savedBrief();
    setBrief(saved);
    setTests(saved.tests.join("\n"));
    setLoaded(true);
    fetchDeployOverview().then((overview) => setRepository(overview.github.token_hint ? overview.github.repository : null), () => undefined);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(BRIEF_KEY, JSON.stringify(brief));
    let current = true;
    const timer = window.setTimeout(() => {
      adminCheckBrief(brief).then(
        (next) => current && (setReport(next), setFailed(false)),
        () => current && setFailed(true),
      );
    }, CHECK_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [brief, loaded]);

  const set = (patch: Partial<Brief>) => {
    setBrief((now) => ({ ...now, ...patch }));
    setTouched((now) => new Set([...now, ...Object.keys(patch)]));
  };
  const clear = () => {
    setBrief(EMPTY_BRIEF);
    setTouched(new Set());
    setTests("");
  };
  const checks = report?.checks.map((check) => ({ ...check, judged: isJudged(check, brief, touched) })) ?? [];
  const failures = checks.filter((check) => check.judged && !check.ok).length;

  return (
    <div className="ab-st">
      <div className="ab-g ab-g2" style={{ gap: 10 }}>
        <div className="k-fld">
          <label className="k-fld-l" htmlFor="brief-kind">
            Kind
          </label>
          <Select id="brief-kind" value={brief.kind ?? ""} placeholder="Pick a kind" options={KINDS} onChange={(value) => set({ kind: value as Brief["kind"] })} />
        </div>
        <div className="k-fld">
          <label className="k-fld-l" htmlFor="brief-name">
            Name
          </label>
          <input id="brief-name" className="k-inp mono" placeholder="series.reorder" value={brief.name} onChange={(event) => set({ name: event.target.value })} {...fieldProps("code")} />
        </div>
      </div>
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="brief-purpose">
          Purpose, in one sentence
        </label>
        <input id="brief-purpose" className="k-inp" value={brief.purpose} onChange={(event) => set({ purpose: event.target.value })} {...fieldProps("text")} />
      </div>
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="brief-contract">
          Contract
        </label>
        <textarea id="brief-contract" className="k-inp" rows={3} placeholder="Inputs, outputs, tier, limits" value={brief.contract} onChange={(event) => set({ contract: event.target.value })} {...areaProps("text")} />
      </div>
      {brief.kind === "tool" && (
        <div className="k-fld">
          <span className="k-fld-l">Effect</span>
          <div className="k-seg" role="radiogroup" aria-label="Effect">
            {["read", "propose", "external"].map((effect) => (
              <button key={effect} type="button" role="radio" aria-checked={brief.effect === effect} className={brief.effect === effect ? "on" : ""} onClick={() => set({ effect })}>
                {effect}
              </button>
            ))}
          </div>
        </div>
      )}
      {brief.kind === "wire_field" && (
        <div className="k-fld">
          <span className="k-fld-l">Contract version</span>
          <div className="k-seg" role="radiogroup" aria-label="Contract version bump">
            {(["minor", "major"] as const).map((bump) => (
              <button key={bump} type="button" role="radio" aria-checked={brief.bump === bump} className={brief.bump === bump ? "on" : ""} onClick={() => set({ bump })}>
                {bump}
              </button>
            ))}
          </div>
        </div>
      )}
      {brief.kind === "screen" && (
        <div className="k-fld">
          <label className="k-fld-l" htmlFor="brief-board">
            Board it follows
          </label>
          <input id="brief-board" className="k-inp mono" placeholder="docs/redesign/…" value={brief.board} onChange={(event) => set({ board: event.target.value })} {...fieldProps("code")} />
        </div>
      )}
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="brief-tests">
          Tests it must pass, one per line
        </label>
        <textarea
          id="brief-tests"
          className="k-inp"
          rows={3}
          placeholder="Unknown part id is refused"
          value={tests}
          onChange={(event) => {
            setTests(event.target.value);
            set({ tests: testsFromText(event.target.value) });
          }}
          {...areaProps("text")}
        />
      </div>
      <div className="k-fld">
        <label className="k-fld-l" htmlFor="brief-safety">
          Safety notes
        </label>
        <input id="brief-safety" className="k-inp" placeholder="What it must never touch" value={brief.safety} onChange={(event) => set({ safety: event.target.value })} {...fieldProps("text")} />
      </div>

      <div className={`ab-card${failures > 0 ? " w" : ""}`} aria-live="polite">
        <div className="ab-row">
          <span className={`ab-k${failures > 0 ? " w" : ""}`}>Validator</span>
          {failed && <span className="ab-chip w">couldn&rsquo;t reach the checker</span>}
          {!failed && report?.ready && <span className="ab-chip g">ready to prepare</span>}
        </div>
        {report && (
          <div className="ab-list">
            {checks.map((check) => (
              <div key={check.id}>
                <span className={`ab-chip ${check.judged ? (check.ok ? "g" : "b") : ""}`}><LineIcon name={check.judged ? (check.ok ? "check" : "close") : "minus"} size={11} /></span>
                <span>{check.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="ab-btns">
        <button type="button" className="ab-btn pri sm" disabled={!report?.ready || !report.prepared} onClick={() => setPreparing(true)}>
          Prepare a pull request
        </button>
        <button type="button" className="ab-btn ghost sm" onClick={clear}>
          Clear the brief
        </button>
      </div>
      {preparing && report?.prepared && <PrepareDialog prepared={report.prepared} repository={repository} onClose={() => setPreparing(false)} />}
    </div>
  );
}
