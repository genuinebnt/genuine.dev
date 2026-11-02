"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { AiFeature } from "../../lib/admin/client";
import { useAiGate } from "../../lib/ai/useAiGate";

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> {
  feature: AiFeature;
  onAsk: () => void;
  /** The action in plain words ("Draft a reply"); the ✦ is added here. */
  children: ReactNode;
  busy?: boolean;
  /** `chip`, `ghost` or `xs` map to the kit's button sizes; the default is the kit's plain button. */
  kind?: "btn" | "chip" | "ghost";
  /** Leave the control out entirely while AI cannot run, for places where a disabled button would be noise. */
  hideWhenUnavailable?: boolean;
}

/**
 * The one Ask AI control. It asks the shared gate whether the feature can run and, if not,
 * stays disabled with the reason as its tooltip instead of failing on click; the cost hint
 * rides in the tooltip so spend is never a surprise.
 */
export default function AskAiButton({ feature, onAsk, children, busy = false, kind = "btn", hideWhenUnavailable = false, className, ...rest }: Props) {
  const gate = useAiGate(feature);
  if (hideWhenUnavailable && !gate.ready) return null;
  const tooltip = gate.reason ?? (gate.budget ? `Uses your AI provider · ${gate.budget}` : undefined);
  const base = kind === "chip" ? "k-chip sm" : kind === "ghost" ? "k-btn xs ghost" : "k-btn xs";
  return (
    <button
      {...rest}
      type="button"
      className={`${base} ask-ai${className ? ` ${className}` : ""}`}
      disabled={!gate.ready || busy || rest.disabled}
      aria-busy={busy || undefined}
      data-tip={tooltip}
      onClick={onAsk}
    >
      <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
      </svg>
      {busy ? "Thinking…" : children}
    </button>
  );
}
