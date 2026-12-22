"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { DEFAULT_BRAND } from "@/lib/pageTitle";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { getNavSummary, getSiteStatus, type SiteStatus } from "../../../lib/api";
import { login } from "../../../lib/auth";
import { loadFooterSummary, type FooterSummary } from "../../../lib/footer";
import type { NavSummary } from "../../../lib/navigation";
import { signInWithPasskey, supportsPasskeys, type PasskeyResult } from "../../../lib/passkeys";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { formatDay, formatTime } from "../../../lib/dates";

const MAX_ATTEMPTS = 5;
const TYPE_MS = 90;

type FormState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "wrong"; attemptsLeft: number }
  | { kind: "locked"; until: Date }
  | { kind: "unreachable" }
  | { kind: "passkey-unknown" };

/**
 * Sign-in (docs/redesign Login board): the live site on the left, the passphrase on the right. Anyone can open
 * this page, so it only shows what a visitor can already read elsewhere on the site.
 */
export default function Login() {
  const router = useRouter();
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<SiteStatus | null>(null);
  const [summary, setSummary] = useState<NavSummary | null>(null);
  const [latest, setLatest] = useState<FooterSummary["latest"]>(null);
  const [passphrase, setPassphrase] = useState("");
  const [show, setShow] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [state, setState] = useState<FormState>({ kind: "idle" });
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    void fetchSiteProfile().then((p) => setBrand(p.brand));
    getSiteStatus().then(setStatus, () => undefined);
    getNavSummary().then(setSummary, () => undefined);
    void loadFooterSummary().then((footer) => setLatest(footer?.latest ?? null));
  }, []);

  // The brand types itself out once.
  useEffect(() => {
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setTyped(brand.slice(0, i));
      if (i >= brand.length) window.clearInterval(id);
    }, TYPE_MS);
    return () => window.clearInterval(id);
  }, [brand]);

  // A lock lifts by itself; the form opens again when it does.
  useEffect(() => {
    if (state.kind !== "locked") return;
    const id = window.setTimeout(() => setState({ kind: "idle" }), Math.max(0, state.until.getTime() - Date.now()));
    return () => window.clearTimeout(id);
  }, [state]);

  const [passkeys, setPasskeys] = useState(false);
  useEffect(() => setPasskeys(supportsPasskeys()), []);

  const locked = state.kind === "locked";
  const checking = state.kind === "checking";
  const used = state.kind === "wrong" ? MAX_ATTEMPTS - state.attemptsLeft : locked ? MAX_ATTEMPTS : 0;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (locked || checking || !passphrase) return;
    setState({ kind: "checking" });
    const result = await login(passphrase);
    switch (result.kind) {
      case "signed-in":
        // Stay in the checking state through the redirect, so the button doesn't flash back.
        router.replace("/admin");
        return;
      case "wrong":
        setState({ kind: "wrong", attemptsLeft: result.attemptsLeft });
        setShakeKey((k) => k + 1);
        return;
      case "locked":
        setState({ kind: "locked", until: new Date(Date.now() + result.retryAfterSecs * 1000) });
        return;
      case "unreachable":
        setState({ kind: "unreachable" });
    }
  }

  async function onPasskey() {
    if (locked || checking) return;
    setState({ kind: "checking" });
    const result: PasskeyResult = await signInWithPasskey();
    switch (result.kind) {
      case "signed-in":
        router.replace("/admin");
        return;
      case "cancelled":
        setState({ kind: "idle" });
        return;
      case "unknown":
        setState({ kind: "passkey-unknown" });
        return;
      case "locked":
        setState({ kind: "locked", until: new Date(Date.now() + result.retryAfterSecs * 1000) });
        return;
      case "unreachable":
        setState({ kind: "unreachable" });
    }
  }

  const articles = summary?.writing.length ?? null;
  const fresh = summary ? (summary.new_this_week > 0 ? `+${summary.new_this_week} this week` : "none this week") : "";

  return (
    <div className="lgn">
      <section className="lg-art" aria-label="The site right now">
        <span className="lg-orb" style={{ width: 380, height: 380, left: -80, top: 120, background: "var(--acc-bg)" }} />
        <span className="lg-orb" style={{ width: 320, height: 320, right: -60, bottom: 80, background: "var(--vio-bg)" }} />
        <Link className="k-logo" href="/" aria-label={`${brand} home`}>
          <span className="k-mk" aria-hidden="true">
            <span style={{ background: "var(--acc)" }} />
            <span style={{ background: "var(--vio)" }} />
            <span style={{ background: "var(--grn)" }} />
            <span style={{ boxShadow: "inset 0 0 0 1px var(--line)" }} />
          </span>
        </Link>
        <div className="lg-story">
          <div className="lg-eyebrow lg-rv" style={{ "--c": "var(--grn)" } as CSSProperties}>
            <span className="hd-dot ping" style={{ "--c": "var(--grn)" } as CSSProperties} />
            The writing desk
          </div>
          <h2 className="lg-rv lg-lede" style={{ "--i": 1 } as CSSProperties}>
            {articles === null ? "The site is up." : `${articles.toLocaleString()} ${articles === 1 ? "article" : "articles"} out.`}{" "}
            Back to the <em className="rgb">desk.</em>
          </h2>
          <div className="lg-term lg-rv" style={{ "--i": 2 } as CSSProperties}>
            <div className="bar">
              <i />
              <i />
              <i />
              <span>{brand}</span>
            </div>
            <pre>
              <span className="d">$</span> curl -s /api/status{"\n"}
              {status ? (
                <>
                  <span className="ok">ok</span> db {status.db_ms.toFixed(1)} ms · build {status.build ?? "dev"}
                </>
              ) : (
                <span className="d">…</span>
              )}
              {"\n"}
              <span className="d">$</span> posts --published{"\n"}
              <span className="p">{articles === null ? "…" : articles.toLocaleString()}</span>
              {fresh ? `  ${fresh}` : ""}
              {"\n"}
              <span className="d">$</span> latest{"\n"}
              {latest ? (
                <>
                  <span className="p">{latest.date ? formatDay(latest.date) : "new"}</span>
                  {`  ${latest.title}`}
                </>
              ) : (
                <span className="d">…</span>
              )}
              {"\n"}
              <span className="d">$</span> <span className="lg-caret" />
            </pre>
          </div>
          <div className="lg-stat lg-rv" style={{ "--i": 3 } as CSSProperties}>
            <div>
              <em>Articles</em>
              <b>{articles === null ? "—" : articles.toLocaleString()}</b>
              <small>{fresh}</small>
            </div>
            <div>
              <em>Series</em>
              <b>{summary ? summary.series.length.toLocaleString() : "—"}</b>
              <small>read in order</small>
            </div>
            <div>
              <em>Deployed</em>
              <b>{status?.build ?? "dev"}</b>
              <small>{status?.build ? "current build" : "local build"}</small>
            </div>
          </div>
        </div>
        <div />
      </section>

      <section className="lg-form">
        <form className="lg-card" onSubmit={onSubmit}>
          <div className="lg-head">
            <div className="lg-type" aria-label={brand}>
              {typed}
              <span className="lg-caret" />
            </div>
            <h1>
              Admin <em className="rgb">access.</em>
            </h1>
            <p>This area is not for you — unless it is.</p>
          </div>
          <div key={shakeKey} className={state.kind === "wrong" ? "lg-shake" : ""}>
            {/* Lets a password manager file the passphrase under this site: the account has no username to type. */}
            <input {...fieldProps("name", { autoComplete: "username" })} type="text" name="username" tabIndex={-1} aria-hidden="true" className="lg-user" />
            <div className="k-fld">
              <label htmlFor="passphrase">Passphrase</label>
              <div className="lg-pw">
                <input {...fieldProps("password", { autoComplete: "current-password" })}
                  id="passphrase"
                  className={`lg-inp${state.kind === "wrong" ? " err" : ""}`}
                  type={show ? "text" : "password"}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  placeholder="enter passphrase…"
                  autoFocus
                  disabled={locked}
                  aria-invalid={state.kind === "wrong"}
                />
                <button className="lg-show" type="button" onClick={() => setShow((v) => !v)} aria-pressed={show}>
                  {show ? "hide" : "show"}
                </button>
              </div>
              {capsLock && <span className="lg-help warn">⇪ Caps Lock is on</span>}
              {state.kind === "wrong" && (
                <span className="lg-help err" role="alert">
                  Wrong passphrase. {state.attemptsLeft} left before a 15-minute lock.
                </span>
              )}
              {state.kind === "passkey-unknown" && (
                <span className="lg-help err" role="alert">
                  No passkey for this site was accepted. Use the passphrase, then add one under Settings → Your account.
                </span>
              )}
              {state.kind === "unreachable" && (
                <span className="lg-help err" role="alert">
                  Couldn&rsquo;t reach the server. Try again.
                </span>
              )}
            </div>
          </div>
          <div className="lg-note">
            <span className="lg-note-dot" />
            This session stays on this device only
          </div>
          <button className="lg-sub" type="submit" disabled={locked || checking}>
            {checking && <span className="lg-spin" />}
            {locked ? "Locked" : checking ? "Checking…" : "Enter →"}
          </button>
          {passkeys && (
            <button className="lg-alt" type="button" onClick={() => void onPasskey()} disabled={locked || checking}>
              Use a passkey
            </button>
          )}
          <div className="lg-foot">
            <Link href="/" className="k-cap">
              ← back to site
            </Link>
            <div className="lg-tries">
              <div className="lg-dots" aria-hidden="true">
                {Array.from({ length: MAX_ATTEMPTS }, (_, n) => (
                  <i key={n} className={n < used ? "u" : ""} />
                ))}
              </div>
              <span className="k-cap">
                {used} / {MAX_ATTEMPTS} attempts
              </span>
            </div>
          </div>
          {locked && (
            <div className="lg-locked" role="alert">
              <div className="lg-locked-t">Locked for 15 minutes</div>
              <p>
                Five wrong passphrases from this network. The form opens again at{" "}
                {formatTime(state.until, { local: true })}.
              </p>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
