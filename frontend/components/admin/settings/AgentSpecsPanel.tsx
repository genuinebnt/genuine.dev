"use client";

import { copyWithToast } from "../../../lib/copyCheck";
import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import {
  adminCheckSpec,
  adminReadSpec,
  adminRenderSpec,
  adminSaveSpec,
  adminSpecsOn,
  adminTurnOffSpec,
  adminTurnOnSpec,
  adminSpecVersions,
  formFromSpec,
  lineDiff,
  namesOf,
  specFromForm,
  STARTER,
  TIERS,
  versionsOf,
  withVersion,
  type SpecChecked,
  type SpecForm,
  type StoredVersion,
} from "../../../lib/admin/agentSpecs";
import { adminPacks } from "../../../lib/admin/packs";
import { showToast } from "../../../lib/toast";
import Segmented from "../../ui/Segmented";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";
import type { MenuIconName } from "../../ui/menuIcons";

const MARK: Record<string, string> = { pass: "y", fail: "n", note: "p" };
const GLYPH: Record<string, MenuIconName> = { pass: "check", fail: "close", note: "alert" };

/**
 * Settings → Agent specs (board A11): the form and the TOML show the same spec and either can be edited. Every draft is
 * checked by the server against the installed packs and the host's caps; a spec can lower its own power, never raise it, so
 * there is no control for the ceiling above the host's. A saved spec is a draft until a version is turned on; then it is an agent
 * under its own name, compiled by the same rules as the ones the contracts declare.
 */
export function AgentSpecsPanel() {
  const [stored, setStored] = useState<StoredVersion[]>([]);
  const [packNames, setPackNames] = useState<string[]>([]);
  const [text, setText] = useState(STARTER);
  const [report, setReport] = useState<SpecChecked | null>(null);
  const [form, setForm] = useState<SpecForm | null>(null);
  const [note, setNote] = useState("");
  const [diffWith, setDiffWith] = useState<{ version: number; toml: string } | null>(null);
  const [on, setOn] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fromForm = useRef(false);
  const renderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(() => adminSpecVersions().then(setStored, () => setError("Couldn't load the stored specs.")), []);
  useEffect(() => {
    void reload();
    adminSpecsOn().then(setOn, () => undefined);
    adminPacks().then((catalogue) => setPackNames(catalogue.packs.map((pack) => pack.name)), () => undefined);
  }, [reload]);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      adminCheckSpec(text).then(
        (checked) => {
          if (!current) return;
          setReport(checked);
          if (fromForm.current) fromForm.current = false;
          else setForm(checked.spec ? formFromSpec(checked.spec) : null);
        },
        () => current && setError("Couldn't check the spec."),
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text]);

  const changeForm = (next: SpecForm) => {
    setForm(next);
    if (!report?.spec) return;
    const base = report.spec;
    if (renderTimer.current) clearTimeout(renderTimer.current);
    renderTimer.current = setTimeout(() => {
      adminRenderSpec(specFromForm(base, next)).then(
        (toml) => {
          fromForm.current = true;
          setText(toml);
        },
        () => setError("The form's values do not make a spec."),
      );
    }, 300);
  };

  const name = report?.spec?.name ?? null;
  const versions = useMemo(() => (name ? versionsOf(stored, name) : []), [stored, name]);
  const unchanged = report?.spec != null && versions.some((version) => version.version === report.spec?.version && version.content_hash === report.content_hash);
  const nextVersion = report?.stored_version != null ? report.stored_version + 1 : (report?.spec?.version ?? 1);

  const open = async (spec: string, version: number) => {
    setError(null);
    try {
      const read = await adminReadSpec(spec, version);
      setText(read.toml);
      setNote("");
      setDiffWith(null);
    } catch (failure) {
      setError(failureReason(failure, "Couldn't open that version."));
    }
  };

  const save = async () => {
    if (!report?.spec) return;
    setBusy(true);
    setError(null);
    try {
      const toSave = report.spec.version >= nextVersion ? text : withVersion(text, nextVersion);
      const saved = await adminSaveSpec(toSave, note);
      showToast({ text: `Saved ${saved.name} as version ${saved.version}` });
      setText(toSave);
      setNote("");
      await reload();
    } catch (failure) {
      setError(failureReason(failure, "Not saved."));
    } finally {
      setBusy(false);
    }
  };

  const turnOn = async (version: number) => {
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      setOn(await adminTurnOnSpec(name, version));
      showToast({ text: `${name} v${version} is on` });
    } catch (failure) {
      setError(failureReason(failure, "Couldn't turn it on."));
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    if (!name) return;
    setBusy(true);
    try {
      setOn(await adminTurnOffSpec(name));
      showToast({ text: `${name} is off` });
    } catch (failure) {
      setError(failureReason(failure, "Couldn't turn it off."));
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    void copyWithToast(text, "TOML copied");
  };
  const paste = () => {
    void navigator.clipboard?.readText().then(setText, () => setError("The browser did not allow reading the clipboard; paste straight into the text box."));
  };

  const compare = async (version: number) => {
    if (!name) return;
    try {
      setDiffWith({ version, toml: (await adminReadSpec(name, version)).toml });
    } catch (failure) {
      setError(failureReason(failure, "Couldn't open that version."));
    }
  };
  const diff = diffWith ? lineDiff(diffWith.toml, text) : null;

  const allPacks = [...new Set([...packNames, ...(form?.packs ?? [])])];

  return (
    <section className="ly-pn set-pn" aria-label="Agent specs" data-tile="agent-specs">
      <h5 className="ly-pnh">
        <span>Agent specs</span>
        <button type="button" onClick={() => { setText(STARTER); setNote(""); setDiffWith(null); }}>
          New spec
        </button>
      </h5>
      <p className="k-cap">
        A spec says what an agent asks for; the host decides what it gets. The ceiling is not a control here: it can only be raised as a host setting. A saved spec is a draft until you turn a version on; then routines and workflows can ask for it by name.
      </p>
      {namesOf(stored).length > 0 && (
        <div className="ab-chips" role="group" aria-label="Stored specs">
          {namesOf(stored).map((each) => {
            const latest = versionsOf(stored, each)[0];
            return (
              <button key={each} type="button" className={`ab-chip${each === name ? " v" : ""}`} onClick={() => void open(each, latest.version)}>
                {each} · v{latest.version}
              </button>
            );
          })}
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="ab-g ab-g2">
        <div className="ab-tile">
          <div className="ab-tag"><b>Form</b> · {name ?? "unreadable"}{report?.spec ? ` · v${report.spec.version} draft` : ""}</div>
          <div className="ab-st">
            {form ? (
              <>
                <div className="ab-g ab-g2" style={{ gap: 10 }}>
                  <label>
                    <span className="ab-k">Role</span>
                    <input {...fieldProps("slug")} className="k-inp" value={form.role} onChange={(event) => changeForm({ ...form, role: event.target.value })} />
                  </label>
                  <label>
                    <span className="ab-k">Model route</span>
                    <input {...fieldProps("slug")} className="k-inp" value={form.route} onChange={(event) => changeForm({ ...form, route: event.target.value })} />
                  </label>
                </div>
                <label>
                  <span className="ab-k">Skills · comma separated</span>
                  <input {...fieldProps("text")} className="k-inp" value={form.skills} onChange={(event) => changeForm({ ...form, skills: event.target.value })} />
                </label>
                <div>
                  <span className="ab-k">Packs · only ones installed</span>
                  <div className="ab-chips" role="group" aria-label="Packs">
                    {allPacks.map((pack) => (
                      <button
                        key={pack}
                        type="button"
                        aria-pressed={form.packs.includes(pack)}
                        className={`ab-chip${form.packs.includes(pack) ? " v" : ""}`}
                        onClick={() => changeForm({ ...form, packs: form.packs.includes(pack) ? form.packs.filter((other) => other !== pack) : [...form.packs, pack] })}
                      >
                        {pack}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  <span className="ab-k">Single tools from other packs · comma separated</span>
                  <input {...fieldProps("code")} className="k-inp mono" value={form.tools} onChange={(event) => changeForm({ ...form, tools: event.target.value })} />
                </label>
                <div>
                  <span className="ab-k">Tier ceiling</span>
                  <Segmented label="Tier ceiling" value={form.tier} options={TIERS.map((tier) => ({ value: tier, label: tier }))} onChange={(tier) => changeForm({ ...form, tier })} mono />
                </div>
                <div className="ab-g ab-g2" style={{ gap: 10 }}>
                  <label>
                    <span className="ab-k">Steps</span>
                    <input {...fieldProps("number")} className="k-inp" placeholder="host default" value={form.steps} onChange={(event) => changeForm({ ...form, steps: event.target.value })} />
                  </label>
                  <label>
                    <span className="ab-k">Cost cap · cents</span>
                    <input {...fieldProps("number")} className="k-inp" placeholder="host default" value={form.cost} onChange={(event) => changeForm({ ...form, cost: event.target.value })} />
                  </label>
                </div>
              </>
            ) : (
              <p className="k-cap">The text on the right does not read as a spec yet, so the form has nothing to show. The check says why.</p>
            )}
            <div className="ab-card w" aria-label="Spec checks">
              <span className="ab-k w">Spec checks</span>
              <div style={{ display: "grid", gap: 5 }}>
                {(report?.checks ?? []).map((check) => (
                  <div className="ab-ck" key={`${check.state}-${check.text}`}>
                    <i className={MARK[check.state]}>{GLYPH[check.state] && <LineIcon name={GLYPH[check.state]} size={11} />}</i>
                    <span>{check.text}</span>
                    <span />
                  </div>
                ))}
                {!report && <span className="ab-m">Checking…</span>}
              </div>
            </div>
            <label>
              <span className="ab-k">Note for this version</span>
              <input {...fieldProps("text")} className="k-inp" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <div className="ab-btns">
              <button type="button" className="ab-btn sm pri" disabled={busy || !report?.spec || unchanged} onClick={() => void save()}>
                {unchanged ? "Saved" : `Save as v${nextVersion}`}
              </button>
            </div>
          </div>
          <small>Raising the ceiling is not a control on this form. It appears only as a host setting you change in Settings → AI.</small>
        </div>

        <div className="ab-tile">
          <div className="ab-tag"><b>TOML</b> · same spec, versioned by content hash</div>
          <div className="ab-st">
            <textarea {...areaProps("code")} className="k-inp mono ab-toml" aria-label="Spec as TOML" spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
            <div className="ab-row" style={{ flexWrap: "wrap" }}>
              <span className="ab-chip">Eval status</span>
              {versions.length === 0 ? <span className="ab-chip w">not run</span> : versions.slice(0, 3).map((version) => <span key={version.version} className="ab-chip w">v{version.version} · not run</span>)}
              {report?.content_hash && <span className="ab-m r">{report.content_hash}</span>}
            </div>
            <div className="ab-btns">
              <button type="button" className="ab-btn sm ghost" onClick={copy}>Copy TOML</button>
              <button type="button" className="ab-btn sm ghost" onClick={paste}>Paste TOML</button>
            </div>
            {versions.length > 0 && (
              <div className="ab-list" aria-label={`Versions of ${name}`}>
                {versions.map((version) => (
                  <div key={version.version}>
                    <span className={`ab-chip${on[version.name] === version.version ? " g" : ""}`}>v{version.version}{on[version.name] === version.version ? " · on" : ""}</span>
                    <span>{version.note || version.content_hash}</span>
                    <span className="ab-btns r">
                      <button type="button" className="ab-btn sm ghost" onClick={() => void compare(version.version)}>Diff</button>
                      <button type="button" className="ab-btn sm ghost" onClick={() => void open(version.name, version.version)}>Open</button>
                      {on[version.name] === version.version ? (
                        <button type="button" className="ab-btn sm ghost" disabled={busy} onClick={() => void turnOff()}>Turn off</button>
                      ) : (
                        <button type="button" className="ab-btn sm ghost" disabled={busy} onClick={() => void turnOn(version.version)}>Turn on</button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {diff && diffWith && (
              <div className="ab-code" aria-label={`Changes since v${diffWith.version}`}>
                <span className="ab-m">v{diffWith.version} → this text</span>
                {diff.every((line) => line.kind === "same") ? "\nNo change." : diff.filter((line) => line.kind !== "same").map((line, index) => (
                  <div key={index} className={line.kind === "added" ? "ab-add" : "ab-del"}>{line.kind === "added" ? "+ " : "− "}{line.text}</div>
                ))}
              </div>
            )}
          </div>
          <small>Import and export are plain text, through the same checks. Saving an older text as the next version is the rollback.</small>
        </div>
      </div>
    </section>
  );
}
