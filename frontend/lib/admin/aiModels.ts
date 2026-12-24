import type { SelectOption } from "../select";
import type { AiProviderKind, AiSettingsView, OfferedModel, OfferedModels } from "./client";

/** The companies a key can be from, as Settings names them. */
export const AI_PROVIDERS: { value: AiProviderKind; label: string }[] = [
  { value: "anthropic", label: "Anthropic" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Gemini" },
  { value: "openrouter", label: "OpenRouter" },
  { value: "openai-compatible", label: "Compatible" },
];

export const providerName = (provider: AiProviderKind): string => AI_PROVIDERS.find(({ value }) => value === provider)?.label ?? provider;

/** One model of one provider. */
export interface ModelPick {
  provider: AiProviderKind;
  model: string;
}

/** A pick as the value of a list's row; empty when nothing is picked. */
export const pickValue = (pick: ModelPick | null): string => (pick ? `${pick.provider}/${pick.model}` : "");

/** The pick a row stands for. A model's own name may hold a slash; a provider's never does. */
export function pickOf(value: string): ModelPick | null {
  const slash = value.indexOf("/");
  return slash < 0 ? null : { provider: value.slice(0, slash) as AiProviderKind, model: value.slice(slash + 1) };
}

const pick = (provider: AiProviderKind, model: string | null): ModelPick | null => (model?.trim() ? { provider, model: model.trim() } : null);

/** The model saved for the owner's work and the one for readers; null where nothing is saved. */
export const savedPicks = (view: AiSettingsView): { main: ModelPick | null; readers: ModelPick | null } => ({
  main: pick(view.provider, view.model),
  readers: pick(view.fast_provider ?? view.provider, view.fast_model),
});

/** Whether the model that does the owner's work has a key, so AI works at all. */
export function aiConnected(view: AiSettingsView): boolean {
  const { main, readers } = savedPicks(view);
  const working = main ?? readers;
  return working !== null && Boolean(view.api_keys_masked[working.provider]);
}

/** What a model cannot do, for the muted text of its row; empty when it can do both or its provider does not say. */
export const lacks = ({ can }: OfferedModel): string[] => (can ? [...(can.see ? [] : ["no pictures"]), ...(can.use_tools ? [] : ["no tools"])] : []);

const row = ({ provider, model }: ModelPick, missing: string[] = []): SelectOption => ({
  value: pickValue({ provider, model }),
  label: model,
  detail: [providerName(provider), ...missing].join(" · "),
});

/** The rows of a model list: everything the providers offer, and what is picked even when they do not offer it. */
export function modelRows(offered: OfferedModels | null, picked: ModelPick | null): SelectOption[] {
  const rows = (offered?.providers ?? []).flatMap(({ provider, models }) => models.map((model) => row({ provider, model: model.name }, lacks(model))));
  return picked && !rows.some(({ value }) => value === pickValue(picked)) ? [row(picked), ...rows] : rows;
}

/** The rows for a name typed by hand: one for each provider with a key, because any of them may have it. */
export const typedRows = (keys: AiSettingsView["api_keys_masked"], typed: string): SelectOption[] =>
  AI_PROVIDERS.filter(({ value }) => keys[value]).map(({ value, label }) => ({ value: pickValue({ provider: value, model: typed }), label: `Use “${typed}”`, detail: label }));

/** Why `picked` cannot answer, or null. `gone` is what the provider says about the model that is saved. */
export function pickProblem(picked: ModelPick | null, keys: AiSettingsView["api_keys_masked"], gone: boolean, offered: OfferedModels | null): string | null {
  if (!picked) return null;
  if (!keys[picked.provider]) return `There is no key for ${providerName(picked.provider)}. Add it above, or pick another model.`;
  if (gone) return `${providerName(picked.provider)} no longer offers “${picked.model}”. Pick another model.`;
  const listed = offered?.providers.find(({ provider }) => provider === picked.provider)?.models.find(({ name }) => name === picked.model);
  return listed?.can?.use_tools === false ? `“${picked.model}” has no tools, and the assistant needs them to answer you or readers. Pick another model.` : null;
}

/** Why the models of `provider` are missing from the lists, or null when they are there. */
export function listProblem(offered: OfferedModels | null, provider: AiProviderKind): string | null {
  const problem = offered?.providers.find((list) => list.provider === provider)?.problem;
  return problem ? `Its models could not be listed: ${problem}.` : null;
}
