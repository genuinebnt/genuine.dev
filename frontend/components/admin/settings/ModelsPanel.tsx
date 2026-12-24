"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { Select } from "@/components/ui/Select";
import SettingField from "./SettingField";
import TestAction, { useTestAction } from "./TestAction";
import { ShareSelect, Switch } from "./controls";
import Segmented from "../../ui/Segmented";
import {
  adminAgentRoutes,
  adminAvailableModels,
  adminExtraModels,
  adminPutAgentRoutes,
  adminPutExtraModels,
  adminPutSwarm,
  adminSwitchRoute,
  adminSwarm,
  adminTestExtraModel,
  defaultModel,
  keepAll,
  routeProblem,
  sizeNeedsMoreModels,
  withChoice,
  withEscalation,
  type AgentRoutes,
  type ExtraModelView,
  type ModelTier,
  type Swarm,
} from "../../../lib/admin/models";
import { testFailureReason } from "../../../lib/admin/aiSettings";
import { failureReason, type AiProviderKind } from "../../../lib/admin/client";
import { plural } from "../../../lib/plural";

const PROVIDERS: { value: AiProviderKind; label: string }[] = [
  { value: "anthropic", label: "Anthropic" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Gemini" },
  { value: "openai-compatible", label: "Compatible" },
];

const TIERS: { value: ModelTier; label: string }[] = [
  { value: "fast", label: "Fast" },
  { value: "balanced", label: "Balanced" },
  { value: "deep", label: "Deep" },
];

const SIZES = [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }));

/**
 * More models beside the main one, and how many may sit on a panel (AGENT-PLAN §69). Everything here saves on its own: a model
 * is added or removed with one press, and the swarm size applies from the next run. At 1 the assistant works with the one main
 * model exactly as before.
 */
export function ModelsPanel() {
  const [models, setModels] = useState<ExtraModelView[] | null>(null);
  const [swarm, setSwarm] = useState<Swarm | null>(null);
  const [agentRoutes, setAgentRoutes] = useState<AgentRoutes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, size, routes] = await Promise.all([adminExtraModels(), adminSwarm(), adminAgentRoutes()]);
      setModels(list);
      setSwarm(size);
      setAgentRoutes(routes);
    } catch {
      setError("The models couldn't be loaded.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(work: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const remove = (route: string) =>
    run(() => adminPutExtraModels(keepAll((models ?? []).filter((m) => m.route !== route))), "That model couldn't be removed.");

  const chooseRoute = (agent: string, route: string | null) =>
    run(async () => void (await adminPutAgentRoutes(withChoice(agentRoutes?.choices ?? {}, agent, route), agentRoutes?.fallbacks ?? {}, agentRoutes?.escalate ?? [])), "That choice couldn't be saved.");

  const chooseFallback = (agent: string, route: string | null) =>
    run(async () => void (await adminPutAgentRoutes(agentRoutes?.choices ?? {}, withChoice(agentRoutes?.fallbacks ?? {}, agent, route), agentRoutes?.escalate ?? [])), "That choice couldn't be saved.");

  const chooseEscalation = (agent: string, on: boolean) =>
    run(async () => void (await adminPutAgentRoutes(agentRoutes?.choices ?? {}, agentRoutes?.fallbacks ?? {}, withEscalation(agentRoutes?.escalate ?? [], agent, on))), "That choice couldn't be saved.");

  const switchRoute = (route: string, on: boolean, percent?: number) => run(() => adminSwitchRoute(route, on, percent), "That switch couldn't be saved.");

  const chooseSize = (size: number) => run(async () => void (await adminPutSwarm(size)), "The panel size couldn't be saved.");

  return (
    <section className="ly-pn set-pn" aria-label="More models">
      <h5 className="ly-pnh">
        <span>More models</span>
      </h5>
      <p className="set-note">
        Other models the assistant can use beside the main one, from any provider. With none added, everything runs on the main model.
      </p>
      {error && (
        <p className="pk-error" role="alert">
          {error}
        </p>
      )}
      {models && models.length > 0 && (
        <ul className="pk-list">
          {models.map((model) => (
            <li key={model.route} className="pk-row">
              <span className="pk-name">{model.route}</span>
              <span className="pk-meta">
                {model.provider} · {model.tier} · {model.model_in_use ?? "no model name"}
                {model.api_key_masked ? ` · ${model.api_key_masked}` : " · no key"}
              </span>
              {model.api_key_masked && <TestModel key={JSON.stringify(model)} route={model.route} />}
              <button type="button" className="set-btn" disabled={busy} onClick={() => void remove(model.route)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {models && <AddModel taken={models.map((m) => m.route)} existing={models} busy={busy} onAdd={(save) => run(save, "That model couldn't be saved. Check its name and key.")} />}
      {agentRoutes && models && models.length > 0 && (
        <>
          <h6 className="set-sub-h">Model for each agent</h6>
          {agentRoutes.agents.map((agent) => (
            <Fragment key={agent}>
              <SettingField id={`agent-model-${agent}`} label={agent} help="Default uses the model its contract names; a choice here goes first and the default stays behind it if that model is down.">
                <Segmented
                  label={`Model for ${agent}`}
                  value={agentRoutes.choices[agent] ?? ""}
                  options={[{ value: "", label: "Default" }, ...agentRoutes.routes.map((route) => ({ value: route, label: route }))]}
                  onChange={(route) => void chooseRoute(agent, route === "" ? null : route)}
                  color="var(--vio)"
                />
              </SettingField>
              <SettingField id={`agent-fallback-${agent}`} label={`${agent}: if it fails`} help="Default keeps what its contract names behind it; a choice here is tried first when the model above is down.">
                <Segmented
                  label={`Fallback model for ${agent}`}
                  value={agentRoutes.fallbacks[agent] ?? ""}
                  options={[{ value: "", label: "Default" }, ...agentRoutes.routes.map((route) => ({ value: route, label: route }))]}
                  onChange={(route) => void chooseFallback(agent, route === "" ? null : route)}
                  color="var(--vio)"
                />
              </SettingField>
              <SettingField
                id={`agent-escalate-${agent}`}
                label={`${agent}: move up a size`}
                help="Off keeps one size throughout. On, when the checker turns its proposals back twice in a row the next step asks the next size up, and it goes back down as soon as one is not turned back."
              >
                <Switch on={agentRoutes.escalate.includes(agent)} label={`Let ${agent} move up a size when the checker keeps turning its proposals back`} disabled={busy} onChange={(on) => void chooseEscalation(agent, on)} />
              </SettingField>
            </Fragment>
          ))}
        </>
      )}
      {agentRoutes && (
        <>
          <h6 className="set-sub-h">Switch a model off</h6>
          {agentRoutes.routes.map((route) => (
            <SettingField
              key={route}
              id={`route-switch-${route}`}
              label={route}
              help={agentRoutes.off.includes(route) ? "Off for every agent. Each uses the next model behind it; one with none left cannot start." : agentRoutes.shares[route] ? `On for ${agentRoutes.shares[route]}% of runs; the rest use the next model behind it. Decided once when a run starts.` : "On for every run. Turn it off if this model is misbehaving, or put it on for a share of runs first; no deploy needed."}
            >
              {!agentRoutes.off.includes(route) && (
                <ShareSelect percent={agentRoutes.shares[route] ?? null} label={`Share of runs that may use ${route}`} disabled={busy} onChange={(percent) => void switchRoute(route, true, percent)} />
              )}
              <Switch on={!agentRoutes.off.includes(route)} label={`Allow agents to use ${route}`} disabled={busy} onChange={(on) => void switchRoute(route, on, agentRoutes.shares[route])} />
            </SettingField>
          ))}
        </>
      )}
      {swarm && (
        <SettingField
          id="swarm-size"
          label="Models on a panel"
          help={
            sizeNeedsMoreModels(swarm.size, swarm.models)
              ? `You have ${plural(swarm.models, "model")} set up, so a panel of ${swarm.size} will ask only those.`
              : "1 keeps one model answering. Above 1 the assistant can ask several different models the same question and compare their answers."
          }
        >
          <Segmented label="Models on a panel" value={String(swarm.size)} options={SIZES.filter((s) => Number(s.value) <= swarm.max)} onChange={(v) => void chooseSize(Number(v))} color="var(--vio)" />
        </SettingField>
      )}
    </section>
  );
}

/** Keyed by the model's own settings above, so a result never outlives the key or name it was about. */
function TestModel({ route }: { route: string }) {
  const run = useCallback(async () => (await adminTestExtraModel(route)).latency_ms, [route]);
  const [state, start] = useTestAction(run, testFailureReason);
  return <TestAction state={state} onTest={start} />;
}

function AddModel({
  taken,
  existing,
  busy,
  onAdd,
}: {
  taken: string[];
  existing: ExtraModelView[];
  busy: boolean;
  onAdd: (save: () => Promise<void>) => Promise<void>;
}) {
  const [route, setRoute] = useState("");
  const [provider, setProvider] = useState<AiProviderKind>("anthropic");
  const [tier, setTier] = useState<ModelTier>("deep");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [key, setKey] = useState("");
  const [open, setOpen] = useState(false);
  const [offered, setOffered] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [offeredError, setOfferedError] = useState<string | null>(null);

  const fallback = defaultModel(provider, tier);
  const problem = route === "" ? null : routeProblem(route, taken);
  const needsName = fallback === null && model.trim() === "";
  const needsUrl = provider === "openai-compatible" && baseUrl.trim() === "";
  const ready = route !== "" && problem === null && !needsName && !needsUrl && key.trim() !== "";

  if (!open) {
    return (
      <button type="button" className="k-btn" onClick={() => setOpen(true)}>
        Add a model
      </button>
    );
  }

  async function loadOffered() {
    setLoading(true);
    setOfferedError(null);
    try {
      setOffered(await adminAvailableModels({ provider, base_url: provider === "openai-compatible" ? baseUrl.trim() : null, api_key: key.trim() }));
    } catch (err) {
      setOffered(null);
      setOfferedError(failureReason(err, "The provider's list couldn't be loaded."));
    } finally {
      setLoading(false);
    }
  }

  function save() {
    return onAdd(async () => {
      await adminPutExtraModels([
        ...keepAll(existing),
        { route, provider, model: model.trim() || null, tier, api_key: key.trim(), base_url: provider === "openai-compatible" ? baseUrl.trim() : null },
      ]);
      setRoute("");
      setModel("");
      setBaseUrl("");
      setKey("");
      setOpen(false);
    });
  }

  return (
    <div className="pk-add">
      <SettingField id="model-route" label="Name" labelFor="model-route-input" error={problem} help="What agents and the panel call it, for example drafts or checks.">
        <input {...fieldProps("code")} id="model-route-input" className="k-inp mono" value={route} onChange={(e) => setRoute(e.target.value.trim())} />
      </SettingField>
      <SettingField id="model-provider" label="Provider">
        <Segmented label="Provider" value={provider} options={PROVIDERS} onChange={setProvider} color="var(--vio)" />
      </SettingField>
      <SettingField id="model-tier" label="Size" help="Fast for quick small jobs, Deep for hard problems and for judging a panel.">
        <Segmented label="Size" value={tier} options={TIERS} onChange={setTier} color="var(--vio)" />
      </SettingField>
      {provider === "openai-compatible" && (
        <SettingField id="model-base" label="Base URL" labelFor="model-base-input" wide>
          <input {...fieldProps("url")} id="model-base-input" className="k-inp mono" value={baseUrl} placeholder="https://your-server/v1" onChange={(e) => setBaseUrl(e.target.value)} />
        </SettingField>
      )}
      <SettingField id="model-key" label="API key" labelFor="model-key-input" wide>
        <input {...fieldProps("secret")} id="model-key-input" type="password" className="k-inp mono" value={key} placeholder="sk-…" onChange={(e) => setKey(e.target.value)} />
      </SettingField>
      <SettingField
        id="model-name"
        label="Model name"
        labelFor="model-name-input"
        wide
        help={(fallback ? "Optional: left empty, this provider's own choice for the size is used." : "This provider has no default, so name the model.") + " With the key above entered, Load models lists what the provider offers; the key is used for that one request and not kept."}
      >
        <Select
          creatable
          mono
          id="model-name-input"
          ariaLabel="Model name"
          value={model}
          placeholder={fallback ?? "Required"}
          options={[...(fallback ? [{ value: "", label: `The provider's own choice (${fallback})` }] : []), ...(offered ?? []).map((name) => ({ value: name, label: name }))]}
          onChange={setModel}
        />
        <button type="button" className="set-btn" disabled={loading || key.trim() === "" || (provider === "openai-compatible" && baseUrl.trim() === "")} onClick={() => void loadOffered()}>
          {loading ? "Loading…" : offered ? `Reload (${offered.length})` : "Load models"}
        </button>
        {offeredError && (
          <span className="pk-error" role="alert">
            {offeredError}
          </span>
        )}
      </SettingField>
      <div className="pk-add-actions">
        <button type="button" className="k-btn" disabled={!ready || busy} onClick={() => void save()}>
          Add model
        </button>
        <button type="button" className="set-btn" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
