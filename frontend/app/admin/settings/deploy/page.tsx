"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SecretField, Switch } from "../../../../components/admin/settings/controls";
import Callout from "../../../../components/ui/Callout";
import EmptyState from "../../../../components/ui/EmptyState";
import { atEnd } from "../../../../lib/followLog";
import { useConfirm, type ConfirmRequest } from "../../../../components/ui/ConfirmDialog";
import { relativeTime } from "../../../../lib/library";
import {
  appendLog,
  controlsFor,
  durationLabel,
  fetchDeployLog,
  fetchDeployOverview,
  newTokenUrl,
  removeDeployToken,
  resultLabel,
  saveDeployToken,
  setAutoDeploy,
  shortSha,
  startDeploy,
  workflowRunsUrl,
  type DeployOverview,
  type DeployRecord,
  type GithubRoute,
} from "../../../../lib/admin/deploy";
import { plural } from "../../../../lib/plural";

const IDLE_REFRESH_MS = 15_000;
const BUSY_REFRESH_MS = 3_000;
const LOG_POLL_MS = 1_200;
/** While the API restarts for the new release its requests fail; keep asking rather than give up. */
const LOG_RETRY_MS = 2_500;

const STATUS_CLASS: Record<DeployRecord["status"], string> = { running: "running", succeeded: "running", failed: "exited", interrupted: "exited" };

type LogView = { lines: string[]; tail: string };

/** Settings → Deploy (docs/redesign `Deploy`): ship master, roll back, and watch the log. */
export default function DeploySettingsPage() {
  const [overview, setOverview] = useState<DeployOverview | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [log, setLog] = useState<LogView>({ lines: [], tail: "" });
  const confirm = useConfirm();
  const [notice, setNotice] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setOverview(await fetchDeployOverview());
      setUnreachable(false);
    } catch {
      setUnreachable(true);
    }
    setNow(new Date());
  }, []);

  const busy = overview?.state?.busy ?? false;
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), busy ? BUSY_REFRESH_MS : IDLE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh, busy]);

  // The log shown is the running deploy's, else the newest one's.
  const shown = overview?.state?.current ?? overview?.state?.history[0] ?? null;
  const shownId = shown?.id ?? null;
  useEffect(() => {
    if (!shownId) return;
    let cancelled = false;
    let offset = 0;
    let view: LogView = { lines: [], tail: "" };
    setLog(view);
    (async () => {
      while (!cancelled) {
        try {
          const chunk = await fetchDeployLog(shownId, offset);
          if (cancelled) return;
          offset = chunk.offset;
          view = appendLog(view.lines, view.tail, chunk.text);
          setLog(view);
          if (chunk.finished) {
            void refresh();
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, LOG_POLL_MS));
        } catch {
          await new Promise((resolve) => setTimeout(resolve, LOG_RETRY_MS));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shownId, refresh]);

  // The log follows new lines until the reader scrolls up, and offers a way back down (M258).
  const [following, setFollowing] = useState(true);
  useEffect(() => {
    const element = logRef.current;
    if (element && following) element.scrollTop = element.scrollHeight;
  }, [log, following]);

  function jumpToLatest() {
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
    setFollowing(true);
  }

  const state = overview?.state ?? null;
  const upstream = overview?.upstream ?? null;
  const controls = controlsFor(overview);
  const behind = upstream?.behind ?? 0;
  const latest = upstream?.latest ?? null;
  const liveSha = state?.head ?? overview?.build ?? null;
  const live = overview ? shortSha(liveSha) : "–";

  function ask(target: string, request: Omit<Extract<ConfirmRequest, { strength: "passphrase" }>, "strength" | "run">, via: "agent" | "github" = "agent") {
    setNotice(null);
    void confirm({
      ...request,
      strength: "passphrase",
      run: async (passphrase) => {
        await startDeploy(target, passphrase, via);
        setNotice(via === "github" ? "GitHub is running the checks and will deploy when they pass." : "Deploy started.");
        await refresh();
      },
    });
  }

  const deployThroughAgent = () =>
    ask("latest", {
      title: `Deploy ${shortSha(latest)} to production`,
      pill: behind > 0 ? plural(behind, "commit") : undefined,
      body: "The site can be unavailable for a few seconds while the new release starts. The database is backed up first, and the deploy rolls back by itself if the new release does not come up.",
      confirmLabel: "Deploy now",
    });
  const rollBack = () =>
    ask("rollback", {
      title: `Roll back to ${shortSha(state?.previous_release ?? null)}`,
      body: "Starts the release before this one from the images still on the server. If this release added a database migration the older one will not start; restore the backup instead (docs/DEPLOY.md).",
      confirmLabel: "Roll back",
      danger: true,
    });
  const deployViaGithub = () =>
    ask(
      "latest",
      {
        title: "Deploy through GitHub Actions",
        body: `Runs the checks for master on ${overview?.github.repository} and deploys when they pass. This can take several minutes and does not show a log here.`,
        confirmLabel: "Run on GitHub",
      },
      "github",
    );

  const adoptGithub = (github: GithubRoute) => setOverview((current) => current && { ...current, github });
  const switchAuto = (on: boolean) =>
    void confirm({
      strength: "passphrase",
      title: on ? "Deploy new commits automatically" : "Stop deploying automatically",
      body: on
        ? "The server checks master every minute and deploys what is new, without running tests. Turn this on only once GitHub no longer deploys, or both will deploy the same commit at once."
        : "New commits wait until you press Deploy latest.",
      confirmLabel: on ? "Turn on" : "Turn off",
      run: async (passphrase) => {
        await setAutoDeploy(on, passphrase);
        await refresh();
      },
    });

  async function removeToken() {
    const sure = await confirm({
      title: "Remove the GitHub token?",
      body: "Deploy through GitHub stops working until you paste a token again. Delete the token on GitHub too if you no longer want it to work.",
      confirmLabel: "Remove token",
      danger: true,
    });
    if (sure) adoptGithub(await removeDeployToken());
  }

  return (
    <SettingsFrame
      section="deploy"
      waiting={!overview && !unreachable}
      tiles={[
        busy && state?.current
          ? { label: "Deploying", value: shortSha(state.current.sha), small: durationLabel(state.current.started_at, null, now), hot: true, color: "var(--warn)" }
          : { label: "Live", value: live, small: state?.history[0] ? relativeTime(state.history[0].started_at, now) : overview ? "running now" : "the site does not answer", hot: Boolean(liveSha), color: "var(--grn)" },
        { label: "Behind master", value: upstream ? behind : "–", small: behind === 1 ? "commit" : "commits" },
      ]}
      aside={
        <>
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>How it works</span></h5>
            <p className="k-help" style={{ margin: 0 }}>
              With a GitHub token, Deploy runs the checks on GitHub Actions and ships master when they pass. The server backs up the database first and rolls back by itself if the new release does not come up. An optional agent on the server adds a live log here.
            </p>
          </section>
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Rollback</span></h5>
            <p className="k-help" style={{ margin: 0 }}>
              Needs the server agent. Goes back to the release before this one, from the images still on the server. If the newer release added a database migration the older one will not start; restore the backup instead.
            </p>
          </section>
        </>
      }
    >
      <ReleasePanel
        overview={overview}
        unreachable={unreachable}
        controls={controls}
        notice={notice}
        live={live}
        latestSha={shortSha(latest)}
        previousSha={shortSha(state?.previous_release ?? null)}
        behind={behind}
        onDeploy={controls.route === "github" ? deployViaGithub : deployThroughAgent}
        onRollBack={rollBack}
        onGithub={deployViaGithub}
        onCheck={() => void refresh()}
        onAuto={switchAuto}
      />
      {overview && (
        <GithubAccess
          github={overview.github}
          onSave={async (token) => adoptGithub(await saveDeployToken(token))}
          onRemove={() => void removeToken()}
        />
      )}
      {upstream && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Not live yet</span>
            <span className="ax-leg">{behind === 0 ? "up to date" : `${plural(behind, "commit")} behind`}</span>
          </h5>
          {upstream.commits.length === 0 ? (
            <EmptyState title="Nothing waiting" query="commits WHERE deployed = false" text="The server is running the newest commit on master." />
          ) : (
            <div className="dp-cs">
              {upstream.commits.map((commit) => (
                <div className="dp-c" key={commit.sha}>
                  <b className="mono">{shortSha(commit.sha)}</b>
                  <span>{commit.subject}</span>
                  <small>{commit.author} · {relativeTime(commit.committed_at, now)}</small>
                </div>
              ))}
            </div>
          )}
          {upstream.fetch_error && <span className="k-help">The server could not ask GitHub for new commits: {upstream.fetch_error}</span>}
        </section>
      )}
      {shown && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>{shown.status === "running" ? `Deploying ${shortSha(shown.sha)}` : `Last deploy · ${shortSha(shown.sha)}`}</span>
            {shown.status === "running" ? (
              <span className="ax-live"><i></i>running · {durationLabel(shown.started_at, null, now)}</span>
            ) : (
              <em className={`ax-st ${STATUS_CLASS[shown.status]}`}>{resultLabel(shown)}</em>
            )}
          </h5>
          <div className="dp-logbox">
            <div
              ref={logRef}
              className="dp-log"
              role="log"
              aria-live="polite"
              tabIndex={0}
              aria-label="Deploy output"
              onScroll={(e) => setFollowing(atEnd(e.currentTarget))}
            >
              {[...log.lines, ...(log.tail ? [log.tail] : [])].map((line, index) => (
                <div key={index}><span>{line}</span></div>
              ))}
            </div>
            {!following && (
              <button type="button" className="dp-jump" onClick={jumpToLatest}>
                Jump to latest ↓
              </button>
            )}
          </div>
          {shown.status === "running" && (
            <span className="k-help">The site can be unavailable for a few seconds when the new release starts; this page reconnects by itself.</span>
          )}
        </section>
      )}
      {state && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh"><span>Recent deploys</span><span className="ax-leg">last 10</span></h5>
          {state.history.length === 0 ? (
            <EmptyState title="No deploys from here yet" query="deploys WHERE started_here" text="Deploys started by CI or by hand are on the public status page." />
          ) : (
            <div className="ax-tbl" role="table" aria-label="Recent deploys">
              <div className="ax-tr th dp-tr" role="row"><span>Build</span><span>When</span><span>Result</span><span>Took</span><span>By</span></div>
              {state.history.map((record) => (
                <div className="ax-tr dp-tr" role="row" key={record.id}>
                  <b>{shortSha(record.sha)}</b>
                  <span className="ax-mono">{relativeTime(record.started_at, now)}</span>
                  <span><em className={`ax-st ${STATUS_CLASS[record.status]}`}>{resultLabel(record)}</em></span>
                  <span className="ax-mono ax-dim">{durationLabel(record.started_at, record.finished_at, now)}</span>
                  <span className="ax-dim">{record.requested_by}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </SettingsFrame>
  );
}

function ReleasePanel(props: {
  overview: DeployOverview | null;
  unreachable: boolean;
  controls: ReturnType<typeof controlsFor>;
  notice: string | null;
  live: string;
  latestSha: string;
  previousSha: string;
  behind: number;
  onDeploy: () => void;
  onRollBack: () => void;
  onGithub: () => void;
  onCheck: () => void;
  onAuto: (on: boolean) => void;
}) {
  const { overview, controls } = props;
  const agent = overview?.agent;
  const pill =
    agent?.status === "ready" ? <span className="k-pill c k-st-pub">agent ready</span>
    : controls.route === "github" ? <span className="k-pill c k-st-pub">through GitHub</span>
    : agent?.status === "unreachable" ? <span className="k-pill c k-st-draft">agent not answering</span>
    : agent?.status === "not_configured" ? <span className="k-pill c k-st-draft">no agent</span>
    : null;

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh"><span>Release</span>{pill}</h5>
      {agent?.status === "unreachable" && (
        <Callout title="The deploy agent is not answering" tone="warn">
          <p>The service on the server may be stopped. On the server run <code>sudo systemctl status genuine-deploy-agent</code>. You can still deploy by hand with <code>just deploy-manual</code>.</p>
        </Callout>
      )}
      {overview && (
        <div className="ly-kv" style={{ fontSize: 12.5 }}>
          <div><span>Live now</span><b>{props.live}</b></div>
          {agent?.status === "ready" && overview.state && (
            <>
              <div><span>Latest on master</span><b>{props.latestSha}</b></div>
              <div><span>Previous release</span><b>{props.previousSha}</b></div>
            </>
          )}
        </div>
      )}
      <div className="dp-acts">
        <button type="button" className="k-btn xs go" disabled={!controls.canDeploy} onClick={props.onDeploy}>
          {props.behind > 0 ? `Deploy latest · ${plural(props.behind, "commit")}` : controls.route === "agent" ? "Redeploy current" : "Deploy latest"}
        </button>
        <button type="button" className="k-btn xs" disabled={!controls.canRollBack} onClick={props.onRollBack}>
          {props.previousSha === "unknown" ? "Roll back" : `Roll back to ${props.previousSha}`}
        </button>
        {controls.route === "agent" && overview?.github.token_hint && (
          <button type="button" className="k-btn xs ghost" onClick={props.onGithub}>Deploy through GitHub</button>
        )}
        <button type="button" className="k-btn xs ghost" onClick={props.onCheck}>Check for new commits</button>
      </div>
      {agent?.status === "ready" && overview?.state && (
        <>
          <Switch on={overview.state.auto} onChange={props.onAuto}>Deploy new commits automatically</Switch>
          <span className="k-help">{overview.state.auto ? "Anything merged to master goes live within a few minutes. Rolling back turns this off." : "Off: new commits wait until you press Deploy latest."}</span>
        </>
      )}
      {controls.reason && <span className="k-help">{controls.reason}</span>}
      {controls.route === "agent" && !controls.canRollBack && <span className="k-help">Roll back is off: no earlier release is recorded on the server.</span>}
      {controls.route === "github" && <span className="k-help">Roll back needs the server agent (docs/DEPLOY.md).</span>}
      {props.notice && <span className="k-help" role="status">{props.notice}</span>}
      {props.unreachable && <span className="k-help" role="status">Can’t reach the site right now. This is expected for a moment while a new release starts; retrying.</span>}
    </section>
  );
}

/** The token that lets this page start a deploy without anyone logging in to the server. */
function GithubAccess({ github, onSave, onRemove }: { github: GithubRoute; onSave: (token: string) => Promise<void>; onRemove: () => void }) {
  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh"><span>GitHub access</span></h5>
      <SecretField
        key={github.token_hint ?? "none"}
        id="deploy-token"
        label="Access token"
        masked={github.token_hint ? `github_pat_••••••••••••••••${github.token_hint}` : null}
        placeholder="github_pat_…"
        help={
          <>
            A fine-grained token for {github.repository} only, with Actions: read and write.{" "}
            <a href={newTokenUrl(github.repository)} target="_blank" rel="noreferrer">Create one on GitHub ↗</a>.
          </>
        }
        onSave={onSave}
      />
      {github.token_hint && (
        <div className="dp-acts">
          <a className="k-btn xs ghost" href={workflowRunsUrl(github.repository)} target="_blank" rel="noreferrer">Watch runs on GitHub ↗</a>
          <button type="button" className="k-btn xs ghost" onClick={onRemove}>Remove token</button>
        </div>
      )}
    </section>
  );
}
