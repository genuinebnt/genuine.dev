/**
 * Pure parse/serialize for the `:::` directive families, mirroring the grammar
 * the backend renderer (`backend/src/infra/render.rs`) expects. The editor's
 * NodeViews edit these structured models; serialization always reproduces valid
 * directive markdown so content round-trips losslessly.
 */

/** Callout color families. `warn` is the historical default (amber) so existing
 *  `:::callout` blocks with no keyword keep their look. The color carries the
 *  meaning — no icons, matching the site's minimal/mono style. */
export const CALLOUT_VARIANTS = ["note", "info", "tip", "warn", "danger", "success"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];
export type Callout = { kind: "callout"; variant: CalloutVariant; title: string; body: string };
export type Aside = { kind: "aside"; emoji: string; title: string; body: string };
/** Icon names the renderer ships (`DIRECTIVE_ICONS` in `infra/render.rs`). Keep in sync. */
export const DIRECTIVE_ICONS = [
  "home",
  "work",
  "layers",
  "book",
  "shield",
  "terminal",
  "flag",
  "star",
  "chip",
  "network",
  "clock",
] as const;
export type DirectiveIcon = (typeof DIRECTIVE_ICONS)[number];

/**
 * Splits a `a | b | c` line back into its fields, undoing exactly the padding
 * `join(" | ")` added and nothing else.
 *
 * `.trim()` here makes the fields untypeable: the editor round-trips
 * model → serialize → parse on **every keystroke**, so a space is always
 * *trailing* at the instant it is typed and a trim deletes it before the next
 * letter arrives.
 *
 * The padding is asymmetric, which is the part worth stating: joining adds a
 * leading space to every field *after the first* and a trailing space to every
 * field *before the last*. Stripping one from each side unconditionally would
 * still eat the author's own trailing space in the final field — which is
 * exactly where a description lives.
 */
function splitFields(line: string): string[] {
  const parts = line.split("|");
  return parts.map((part, index) => {
    const withoutLead = index > 0 ? part.replace(/^ /, "") : part;
    return index < parts.length - 1 ? withoutLead.replace(/ $/, "") : withoutLead;
  });
}

/** Drops empty fields off the end, keeping at least `keep` of them. */
function dropTrailingEmpty(fields: string[], keep: number): string[] {
  const out = [...fields];
  while (out.length > keep && out[out.length - 1] === "") out.pop();
  return out;
}

export type TimelineItem = {
  year: string;
  title: string;
  desc: string;
  /** Blank means "let the renderer choose". */
  icon: string;
  /** Highlighted entry; the renderer highlights the first when none is marked. */
  current: boolean;
};
export type Timeline = { kind: "timeline"; items: TimelineItem[] };
/** Service-card accent colours. Colour-named so the picker label matches the swatch;
 *  the backend maps the key to `.svc-card.<key>` styling. (Legacy role names —
 *  gateway/queue/worker/delivery/scheduler/admin — still render for old content.) */
export const CARD_COLORS = [
  { key: "blue", color: "var(--blue)" },
  { key: "teal", color: "var(--teal)" },
  { key: "green", color: "var(--green)" },
  { key: "purple", color: "var(--purple)" },
  { key: "amber", color: "var(--warn)" },
  { key: "pink", color: "var(--pink)" },
] as const;
export type Card = { color: string; name: string; owns: string; tags: string[]; details: string };
/** Concept-card domains (in the `tabs` directive) → swatch colour. */
export const CONCEPT_DOMAINS = [
  { key: "dist", color: "var(--blue)" },
  { key: "sysdes", color: "var(--teal)" },
  { key: "micro", color: "var(--purple)" },
  { key: "rust", color: "var(--warn)" },
  { key: "perf", color: "#e879f9" },
  { key: "dsa", color: "var(--green)" },
] as const;
export type Quote = { kind: "quote"; attribution: string; body: string };
export type Details = { kind: "details"; summary: string; body: string };
export type Cards = { kind: "cards"; cards: Card[] };
export type GridItem = { service: string; body: string };
export type Grid = { kind: "grid"; items: GridItem[] };
export type Signal = { title: string; body: string };
export type Signals = { kind: "signals"; items: Signal[] };
export type Decision = { title: string; body: string };
export type Accordion = {
  kind: "accordion";
  num: string;
  title: string;
  subtitle: string;
  decisions: Decision[];
};
export type Concept = { domain: string; name: string; body: string };
export type Tab = { label: string; concepts: Concept[] };
export type Tabs = { kind: "tabs"; tabs: Tab[] };
export type DiagramStep = { caption: string; svg: string };
/** `wide` lifts the default reading-width cap — for a diagram that needs more room. */
export type DiagramSequence = { kind: "diagram-sequence"; wide: boolean; steps: DiagramStep[] };
export type IconCard = { icon: string; title: string; desc: string };
/** `accent` tints the icon wells — one highlighted card vs a run of equal ones. */
export type IconCards = { kind: "icon-cards"; accent: boolean; cards: IconCard[] };
/** Anything without a dedicated structured editor — edited as raw source. */
export type Raw = { kind: "raw"; name: string; source: string };

export type Directive =
  | Callout
  | Aside
  | Quote
  | Details
  | Timeline
  | Cards
  | Grid
  | Signals
  | Accordion
  | Tabs
  | DiagramSequence
  | IconCards
  | Raw;

/** Families that have a structured form editor. */
export const STRUCTURED = new Set([
  "callout",
  "aside",
  "quote",
  "details",
  "timeline",
  "icon-cards",
  "cards",
  "grid",
  "signals",
  "accordion",
  "tabs",
  "diagram-sequence",
]);

const stripQuotes = (s: string) => s.trim().replace(/^"|"$/g, "");

/** Split a directive source into its first line's args and inner body. */
function argsAndBody(source: string): { args: string; body: string } {
  const lines = source.split("\n");
  const first = lines[0].trim().replace(/^:::/, "").trim();
  const sp = first.indexOf(" ");
  const args = sp === -1 ? "" : first.slice(sp + 1).trim();

  let end = lines.length;
  for (let i = lines.length - 1; i > 0; i--) {
    if (lines[i].trim() === ":::") {
      end = i;
      break;
    }
  }
  return { args, body: lines.slice(1, end).join("\n") };
}

/** Depth-aware split of `:::name arg … :::` sub-blocks inside a body. */
function subDirectives(body: string, name: string): { arg: string; body: string }[] {
  const open = `:::${name}`;
  const lines = body.split("\n");
  const out: { arg: string; body: string }[] = [];
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (t === open || t.startsWith(`${open} `)) {
      const arg = t.slice(open.length).trim();
      const sub: string[] = [];
      let depth = 1;
      i++;
      for (; i < lines.length; i++) {
        const u = lines[i].trim();
        if (u === ":::") {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        } else if (u.startsWith(":::") && u.replace(/^:+/, "").trim() !== "") {
          depth++;
        }
        sub.push(lines[i]);
      }
      out.push({ arg, body: sub.join("\n").trim() });
    } else {
      i++;
    }
  }
  return out;
}

export function parseDirective(name: string, source: string): Directive {
  switch (name) {
    case "callout": {
      const { args, body } = argsAndBody(source);
      // Optional leading variant keyword: `:::callout info "Title"`. Absent → warn.
      let rest = args.trim();
      let variant: CalloutVariant = "warn";
      const firstSp = rest.indexOf(" ");
      const firstTok = firstSp === -1 ? rest : rest.slice(0, firstSp);
      if ((CALLOUT_VARIANTS as readonly string[]).includes(firstTok)) {
        variant = firstTok as CalloutVariant;
        rest = firstSp === -1 ? "" : rest.slice(firstSp + 1).trim();
      }
      // Title is the quoted remainder; tolerate a legacy leading icon token before it.
      const q = rest.indexOf('"');
      const title = q === -1 ? rest : stripQuotes(rest.slice(q));
      return { kind: "callout", variant, title, body };
    }
    case "aside": {
      const { args, body } = argsAndBody(source);
      const sp = args.indexOf(" ");
      const emoji = sp === -1 ? "🦀" : args.slice(0, sp);
      const title = stripQuotes(sp === -1 ? args : args.slice(sp + 1));
      return { kind: "aside", emoji, title, body };
    }
    case "quote": {
      const { args, body } = argsAndBody(source);
      return { kind: "quote", attribution: stripQuotes(args.trim()), body };
    }
    case "details": {
      const { args, body } = argsAndBody(source);
      return { kind: "details", summary: stripQuotes(args.trim()), body };
    }
    case "timeline": {
      const { body } = argsAndBody(source);
      const items = body
        .split("\n")
        // `trimStart` only: a trailing space belongs to the last field, and
        // stripping it here is the same untypeable-space bug as trimming fields.
        .filter((l) => l.trim() !== "")
        .map((l) => l.trimStart())
        .map((line): TimelineItem => {
          // Pipe form (`2026 | Title | Desc | icon | current`) is detected by the
          // separator, exactly as the renderer does, so a description containing
          // an em dash can't be mistaken for the legacy form.
          if (line.includes("|")) {
            const [year = "", title = "", desc = "", ...flags] = splitFields(line);
            return {
              year,
              title,
              desc,
              icon: flags.find((f) => f !== "current" && f !== "") ?? "",
              current: flags.includes("current"),
            };
          }
          const sp = line.indexOf(" ");
          const year = sp === -1 ? "" : line.slice(0, sp);
          const rest = sp === -1 ? line : line.slice(sp + 1);
          const dash = rest.indexOf(" — ");
          return dash === -1
            ? { year, title: rest, desc: "", icon: "", current: false }
            : {
                year,
                title: rest.slice(0, dash),
                desc: rest.slice(dash + 3),
                icon: "",
                current: false,
              };
        });
      return { kind: "timeline", items };
    }
    case "icon-cards": {
      const { args, body } = argsAndBody(source);
      const cards = body
        .split("\n")
        .filter((l) => l.trim() !== "")
        .map((l) => l.trimStart())
        .map((line): IconCard => {
          const [icon = "", title = "", desc = ""] = splitFields(line);
          return { icon, title, desc };
        });
      return { kind: "icon-cards", accent: args.trim() === "accent", cards };
    }
    case "cards": {
      const { body } = argsAndBody(source);
      const cards = subDirectives(body, "card").map(({ arg, body: cb }) => {
        const parts = arg.split('"');
        const tags = cb
          .split("\n")
          .filter((l) => l.trim().startsWith("-"))
          .map((l) => l.trim().replace(/^-\s*/, ""));
        const details = cb
          .split("\n")
          .filter((l) => l.trim() && !l.trim().startsWith("-"))
          .join(" ")
          .trim();
        return {
          color: (parts[0] ?? "").trim(),
          name: (parts[1] ?? "").trim(),
          owns: (parts[3] ?? "").trim(),
          tags,
          details,
        };
      });
      return { kind: "cards", cards };
    }
    case "grid": {
      const { body } = argsAndBody(source);
      const items = subDirectives(body, "gitem").map(({ arg, body: gb }) => ({
        service: stripQuotes(arg),
        body: gb,
      }));
      return { kind: "grid", items };
    }
    case "signals": {
      const { body } = argsAndBody(source);
      const items = subDirectives(body, "signal").map(({ arg, body: sb }) => ({
        title: stripQuotes(arg),
        body: sb,
      }));
      return { kind: "signals", items };
    }
    case "accordion": {
      const { args, body } = argsAndBody(source);
      const parts = args.split('"');
      const decisions = subDirectives(body, "decision").map(({ arg, body: db }) => ({
        title: stripQuotes(arg),
        body: db,
      }));
      return {
        kind: "accordion",
        num: (parts[0] ?? "").trim(),
        title: (parts[1] ?? "").trim(),
        subtitle: (parts[3] ?? "").trim(),
        decisions,
      };
    }
    case "tabs": {
      const { body } = argsAndBody(source);
      return { kind: "tabs", tabs: parseTabs(body) };
    }
    case "diagram-sequence": {
      const { args, body } = argsAndBody(source);
      const steps = subDirectives(body, "step").map(({ arg, body: sb }) => ({
        caption: stripQuotes(arg),
        svg: sb,
      }));
      return { kind: "diagram-sequence", wide: args.trim() === "wide", steps };
    }
    default:
      return { kind: "raw", name, source };
  }
}

/** Each tab is a closed `:::tab "label" … :::` block containing concept blocks. */
function parseTabs(body: string): Tab[] {
  return subDirectives(body, "tab").map(({ arg, body: tb }) => {
    const concepts = subDirectives(tb, "concept").map(({ arg: cArg, body: cb }) => {
      const sp = cArg.indexOf(" ");
      return {
        domain: sp === -1 ? "" : cArg.slice(0, sp).trim(),
        name: stripQuotes(sp === -1 ? "" : cArg.slice(sp + 1)),
        body: cb,
      };
    });
    return { label: stripQuotes(arg), concepts };
  });
}

export function serializeDirective(d: Directive): string {
  switch (d.kind) {
    case "callout": {
      // Omit the keyword for the default (warn) so legacy content diffs stay clean.
      const prefix = d.variant === "warn" ? "" : `${d.variant} `;
      return `:::callout ${prefix}"${d.title}"\n${d.body}\n:::`;
    }
    case "aside":
      return `:::aside ${d.emoji} "${d.title}"\n${d.body}\n:::`;
    case "quote":
      return `:::quote "${d.attribution}"\n${d.body}\n:::`;
    case "details":
      return `:::details "${d.summary}"\n${d.body}\n:::`;
    case "timeline":
      // Always the pipe form: it is the only one that can carry an icon or the
      // current marker, and it round-trips a description containing an em dash.
      return `:::timeline\n${d.items
        .map((i) =>
          // Drops trailing *empty fields* — a regex over the joined string would
          // also eat a space the author typed at the end of the description.
          dropTrailingEmpty([i.year, i.title, i.desc, i.icon, i.current ? "current" : ""], 2).join(
            " | ",
          ),
        )
        .join("\n")}\n:::`;
    case "icon-cards":
      return `:::icon-cards${d.accent ? " accent" : ""}\n${d.cards
        .map((c) => dropTrailingEmpty([c.icon, c.title, c.desc], 2).join(" | "))
        .join("\n")}\n:::`;
    case "cards":
      return `:::cards\n${d.cards
        .map((c) => {
          const inner = [...c.tags.map((t) => `- ${t}`), c.details]
            .filter((l) => l.trim())
            .join("\n");
          return `:::card ${c.color} "${c.name}" "${c.owns}"\n${inner}\n:::`;
        })
        .join("\n")}\n:::`;
    case "grid":
      return `:::grid\n${d.items
        .map((g) => `:::gitem "${g.service}"\n${g.body}\n:::`)
        .join("\n")}\n:::`;
    case "signals":
      return `:::signals\n${d.items
        .map((s) => `:::signal "${s.title}"\n${s.body}\n:::`)
        .join("\n")}\n:::`;
    case "accordion":
      return `:::accordion ${d.num} "${d.title}" "${d.subtitle}"\n${d.decisions
        .map((dec) => `:::decision "${dec.title}"\n${dec.body}\n:::`)
        .join("\n")}\n:::`;
    case "tabs":
      return `:::tabs\n${d.tabs
        .map(
          (t) =>
            `:::tab "${t.label}"\n${t.concepts
              .map((c) => `:::concept ${c.domain} "${c.name}"\n${c.body}\n:::`)
              .join("\n")}\n:::`,
        )
        .join("\n")}\n:::`;
    case "diagram-sequence":
      return `:::diagram-sequence${d.wide ? " wide" : ""}\n${d.steps
        .map((s) => `:::step "${s.caption}"\n${s.svg}\n:::`)
        .join("\n")}\n:::`;
    case "raw":
      return d.source;
  }
}
