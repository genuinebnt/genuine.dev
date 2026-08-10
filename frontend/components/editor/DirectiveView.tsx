"use client";

import { NodeViewWrapper } from "@tiptap/react";
import { useMemo } from "react";
import {
  parseDirective,
  serializeDirective,
  CALLOUT_VARIANTS,
  CARD_COLORS,
  CONCEPT_DOMAINS,
  DIRECTIVE_ICONS,
  type Directive,
} from "../../lib/directives";
import UiCheckbox from "../ui/UiCheckbox";

/**
 * React NodeView for `:::` directive blocks. Renders a structured form for the
 * families with a dedicated editor, and a raw-source textarea for the rest.
 * Every edit re-serializes to directive markdown stored on the node.
 */
/** Callout family → accent colour, so the editing card previews the chosen colour live. */
const CALLOUT_ACCENTS: Record<string, string> = {
  note: "var(--muted)",
  info: "var(--blue)",
  tip: "var(--teal)",
  warn: "var(--warn)",
  danger: "var(--red)",
  success: "var(--green)",
};

/** Accent for a directive block: callout by variant, aside purple, everything else acc. */
function directiveAccent(model: Directive): string {
  if (model.kind === "callout") return CALLOUT_ACCENTS[model.variant] ?? "var(--acc)";
  if (model.kind === "aside") return "var(--purple)";
  if (model.kind === "quote") return "var(--blue)";
  if (model.kind === "details") return "var(--muted)";
  return "var(--acc)";
}

export function DirectiveView({ node, updateAttributes, deleteNode, selected }: any) {
  const name: string = node.attrs.name || "block";
  const source: string = node.attrs.source || "";
  const model = useMemo(() => parseDirective(name, source), [name, source]);
  const accent = directiveAccent(model);

  const commit = (next: Directive) =>
    updateAttributes({ source: serializeDirective(next), name });

  return (
    <NodeViewWrapper
      className={`tt-dir${selected ? " tt-dir-selected" : ""}`}
      data-name={name}
      style={{ "--dir-accent": accent } as React.CSSProperties}
    >
      <div className="tt-dir-head">
        <span className="tt-dir-badge">{name}</span>
        <span className="tt-dir-spacer" />
        <button
          type="button"
          className="tt-dir-remove"
          title="Remove block"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => deleteNode()}
        >
          Remove
        </button>
      </div>
      <div className="tt-dir-body">
        <DirectiveForm model={model} commit={commit} rawSource={source} onRaw={(s) => updateAttributes({ source: s, name })} />
      </div>
    </NodeViewWrapper>
  );
}

function DirectiveForm({
  model,
  commit,
  rawSource,
  onRaw,
}: {
  model: Directive;
  commit: (d: Directive) => void;
  rawSource: string;
  onRaw: (s: string) => void;
}) {
  switch (model.kind) {
    case "callout": {
      return (
        <>
          <Field label="Style">
            <div className="tt-variant-row" role="radiogroup" aria-label="Callout style">
              {CALLOUT_VARIANTS.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={model.variant === v}
                  className={`tt-variant callout-${v}${model.variant === v ? " active" : ""}`}
                  onClick={() => commit({ ...model, variant: v })}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  {v}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Title">
            <input value={model.title} onChange={(e) => commit({ ...model, title: e.target.value })} />
          </Field>
          <Field label="Body (markdown)">
            <textarea rows={3} value={model.body} onChange={(e) => commit({ ...model, body: e.target.value })} />
          </Field>
        </>
      );
    }
    case "aside": {
      return (
        <>
          <div className="tt-row">
            <Field label="Emoji" width="64px">
              <input value={model.emoji} onChange={(e) => commit({ ...model, emoji: e.target.value })} />
            </Field>
            <Field label="Title" grow>
              <input value={model.title} onChange={(e) => commit({ ...model, title: e.target.value })} />
            </Field>
          </div>
          <Field label="Body (markdown)">
            <textarea rows={3} value={model.body} onChange={(e) => commit({ ...model, body: e.target.value })} />
          </Field>
        </>
      );
    }
    case "quote": {
      return (
        <>
          <Field label="Quote (markdown)">
            <textarea rows={3} value={model.body} onChange={(e) => commit({ ...model, body: e.target.value })} />
          </Field>
          <Field label="Attribution (optional)">
            <input placeholder="Ada Lovelace — Notes, 1843" value={model.attribution} onChange={(e) => commit({ ...model, attribution: e.target.value })} />
          </Field>
        </>
      );
    }
    case "details": {
      return (
        <>
          <Field label="Summary (click to expand)">
            <input placeholder="Show the solution" value={model.summary} onChange={(e) => commit({ ...model, summary: e.target.value })} />
          </Field>
          <Field label="Body (markdown, hidden until opened)">
            <textarea rows={4} value={model.body} onChange={(e) => commit({ ...model, body: e.target.value })} />
          </Field>
        </>
      );
    }
    case "timeline":
      return (
        <ListEditor
          items={model.items}
          blank={{ year: "", title: "", desc: "", icon: "", current: false }}
          onChange={(items) => commit({ ...model, items })}
          render={(item, set) => (
            <>
              <div className="tt-row">
                <Field label="Year" width="72px">
                  <input value={item.year} onChange={(e) => set({ ...item, year: e.target.value })} />
                </Field>
                <Field label="Title" grow>
                  <input value={item.title} onChange={(e) => set({ ...item, title: e.target.value })} />
                </Field>
              </div>
              <Field label="Description">
                <input value={item.desc} onChange={(e) => set({ ...item, desc: e.target.value })} />
              </Field>
              <div className="tt-row">
                <Field label="Icon" width="150px">
                  <select value={item.icon} onChange={(e) => set({ ...item, icon: e.target.value })}>
                    <option value="">auto</option>
                    {DIRECTIVE_ICONS.map((icon) => (
                      <option key={icon} value={icon}>
                        {icon}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Highlighted" width="120px">
                  <UiCheckbox
                    checked={item.current}
                    onChange={(next) => set({ ...item, current: next })}
                    label="current"
                  />
                </Field>
              </div>
            </>
          )}
        />
      );
    case "icon-cards":
      return (
        <>
          <Field label="Emphasis">
            <UiCheckbox
              checked={model.accent}
              onChange={(next) => commit({ ...model, accent: next })}
              label="accent (tints the icon wells)"
            />
          </Field>
          <ListEditor
            items={model.cards}
            blank={{ icon: "", title: "", desc: "" }}
            onChange={(cards) => commit({ ...model, cards })}
            render={(card, set) => (
              <>
                <div className="tt-row">
                  <Field label="Icon" width="150px">
                    <select value={card.icon} onChange={(e) => set({ ...card, icon: e.target.value })}>
                      <option value="">choose…</option>
                      {DIRECTIVE_ICONS.map((icon) => (
                        <option key={icon} value={icon}>
                          {icon}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Title" grow>
                    <input value={card.title} onChange={(e) => set({ ...card, title: e.target.value })} />
                  </Field>
                </div>
                <Field label="Description">
                  <input value={card.desc} onChange={(e) => set({ ...card, desc: e.target.value })} />
                </Field>
              </>
            )}
          />
        </>
      );
    case "cards":
      return (
        <ListEditor
          items={model.cards}
          blank={{ color: "blue", name: "", owns: "", tags: [], details: "" }}
          onChange={(cards) => commit({ ...model, cards })}
          render={(card, set) => (
            <>
              <Field label="Accent colour">
                <SwatchRow options={CARD_COLORS} value={card.color} onChange={(k) => set({ ...card, color: k })} ariaLabel="Card accent colour" />
              </Field>
              <Field label="Name">
                <input value={card.name} onChange={(e) => set({ ...card, name: e.target.value })} />
              </Field>
              <Field label="Owns">
                <input value={card.owns} onChange={(e) => set({ ...card, owns: e.target.value })} />
              </Field>
              <Field label="Tags (comma-separated)">
                <input
                  value={card.tags.join(", ")}
                  onChange={(e) => set({ ...card, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })}
                />
              </Field>
              <Field label="Details">
                <textarea rows={2} value={card.details} onChange={(e) => set({ ...card, details: e.target.value })} />
              </Field>
            </>
          )}
        />
      );
    case "grid":
      return (
        <ListEditor
          items={model.items}
          blank={{ service: "", body: "" }}
          onChange={(items) => commit({ ...model, items })}
          render={(item, set) => (
            <>
              <Field label="Service">
                <input value={item.service} onChange={(e) => set({ ...item, service: e.target.value })} />
              </Field>
              <Field label="Body">
                <textarea rows={2} value={item.body} onChange={(e) => set({ ...item, body: e.target.value })} />
              </Field>
            </>
          )}
        />
      );
    case "signals":
      return (
        <ListEditor
          items={model.items}
          blank={{ title: "", body: "" }}
          onChange={(items) => commit({ ...model, items })}
          render={(item, set) => (
            <>
              <Field label="Title">
                <input value={item.title} onChange={(e) => set({ ...item, title: e.target.value })} />
              </Field>
              <Field label="Body">
                <textarea rows={2} value={item.body} onChange={(e) => set({ ...item, body: e.target.value })} />
              </Field>
            </>
          )}
        />
      );
    case "accordion":
      return (
        <>
          <div className="tt-row">
            <Field label="No." width="56px">
              <input value={model.num} onChange={(e) => commit({ ...model, num: e.target.value })} />
            </Field>
            <Field label="Title" grow>
              <input value={model.title} onChange={(e) => commit({ ...model, title: e.target.value })} />
            </Field>
            <Field label="Subtitle" grow>
              <input value={model.subtitle} onChange={(e) => commit({ ...model, subtitle: e.target.value })} />
            </Field>
          </div>
          <ListEditor
            items={model.decisions}
            blank={{ title: "", body: "" }}
            onChange={(decisions) => commit({ ...model, decisions })}
            render={(dec, set) => (
              <>
                <Field label="Decision">
                  <input value={dec.title} onChange={(e) => set({ ...dec, title: e.target.value })} />
                </Field>
                <Field label="Body">
                  <textarea rows={2} value={dec.body} onChange={(e) => set({ ...dec, body: e.target.value })} />
                </Field>
              </>
            )}
          />
        </>
      );
    case "tabs":
      return (
        <ListEditor
          items={model.tabs}
          blank={{ label: "", concepts: [] }}
          onChange={(tabs) => commit({ ...model, tabs })}
          render={(tab, setTab) => (
            <>
              <Field label="Tab label">
                <input value={tab.label} onChange={(e) => setTab({ ...tab, label: e.target.value })} />
              </Field>
              <ListEditor
                items={tab.concepts}
                blank={{ domain: "micro", name: "", body: "" }}
                onChange={(concepts) => setTab({ ...tab, concepts })}
                render={(c, set) => (
                  <>
                    <Field label="Domain">
                      <SwatchRow options={CONCEPT_DOMAINS} value={c.domain} onChange={(k) => set({ ...c, domain: k })} ariaLabel="Concept domain" />
                    </Field>
                    <Field label="Name">
                      <input value={c.name} onChange={(e) => set({ ...c, name: e.target.value })} />
                    </Field>
                    <Field label="Body">
                      <textarea rows={2} value={c.body} onChange={(e) => set({ ...c, body: e.target.value })} />
                    </Field>
                  </>
                )}
              />
            </>
          )}
        />
      );
    case "diagram-sequence":
      return (
        <>
          <UiCheckbox
            checked={model.wide}
            onChange={(wide) => commit({ ...model, wide })}
            label="Wide (lift the reading-width cap)"
          />
          <ListEditor
            items={model.steps}
            blank={{ caption: "", svg: "" }}
            onChange={(steps) => commit({ ...model, steps })}
            reorderable
            render={(step, setStep) => (
              <>
                <Field label="Caption (optional)">
                  <input value={step.caption} onChange={(e) => setStep({ ...step, caption: e.target.value })} />
                </Field>
                <Field label="SVG">
                  <textarea
                    rows={4}
                    className="tt-mono"
                    spellCheck={false}
                    value={step.svg}
                    onChange={(e) => setStep({ ...step, svg: e.target.value })}
                  />
                </Field>
              </>
            )}
          />
        </>
      );
    case "raw":
      return (
        <Field label="Source (advanced)">
          <textarea
            className="tt-mono"
            rows={Math.min(16, rawSource.split("\n").length + 1)}
            value={rawSource}
            spellCheck={false}
            onChange={(e) => onRaw(e.target.value)}
          />
        </Field>
      );
  }
}

/** Colour swatch-pill picker; the selected pill fills with its own colour. */
function SwatchRow({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: readonly { key: string; color: string }[];
  value: string;
  onChange: (key: string) => void;
  ariaLabel: string;
}) {
  return (
    <div className="tt-variant-row" role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            className={`tt-swatch${active ? " active" : ""}`}
            style={active ? { borderColor: o.color, background: `color-mix(in srgb, ${o.color} 14%, transparent)`, color: o.color } : undefined}
            onClick={() => onChange(o.key)}
            onMouseDown={(e) => e.preventDefault()}
          >
            <span className="tt-swatch-dot" style={{ background: o.color }} />
            {o.key}
          </button>
        );
      })}
    </div>
  );
}

function Field({
  label,
  children,
  grow,
  width,
}: {
  label: string;
  children: React.ReactNode;
  grow?: boolean;
  width?: string;
}) {
  return (
    <label className="tt-field" style={{ flex: grow ? 1 : undefined, width }}>
      <span className="tt-field-label">{label}</span>
      {children}
    </label>
  );
}

/** Generic add/remove list editor used by the multi-item directive families.
 *  `reorderable` adds move-up/move-down buttons — off by default so existing
 *  callers are unaffected; opt in where order is part of the content's meaning
 *  (e.g. a diagram sequence's steps), not just an unordered collection. */
function ListEditor<T>({
  items,
  blank,
  onChange,
  render,
  reorderable = false,
}: {
  items: T[];
  blank: T;
  onChange: (items: T[]) => void;
  render: (item: T, set: (next: T) => void) => React.ReactNode;
  reorderable?: boolean;
}) {
  const setAt = (idx: number, next: T) =>
    onChange(items.map((it, i) => (i === idx ? next : it)));
  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };
  return (
    <div className="tt-list">
      {items.map((item, idx) => (
        <div className="tt-list-item" key={idx}>
          <div className="tt-list-fields">{render(item, (next) => setAt(idx, next))}</div>
          {reorderable && (
            <div className="tt-list-order">
              <button
                type="button"
                className="tt-list-move"
                title="Move up"
                disabled={idx === 0}
                onClick={() => move(idx, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="tt-list-move"
                title="Move down"
                disabled={idx === items.length - 1}
                onClick={() => move(idx, 1)}
              >
                ↓
              </button>
            </div>
          )}
          <button
            type="button"
            className="tt-list-remove"
            title="Remove"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
          >
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="tt-list-add" onClick={() => onChange([...items, structuredClone(blank)])}>
        + Add
      </button>
    </div>
  );
}
