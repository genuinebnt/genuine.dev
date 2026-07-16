/** Starter source for each directive family, used by the "Insert block" menu. */
export const DIRECTIVE_TEMPLATES: { label: string; source: string }[] = [
  {
    label: "Callout",
    source: ':::callout "Heads up"\nSomething worth flagging.\n:::',
  },
  {
    label: "Character aside",
    source: ":::aside 🦀 \"Ferris' hot tip\"\nA personal note from the mascot.\n:::",
  },
  {
    label: "Pull quote",
    source: ':::quote "Ada Lovelace — Notes, 1843"\nThe Analytical Engine weaves algebraic patterns.\n:::',
  },
  {
    label: "Details / spoiler",
    source: ':::details "Show the solution"\nThe hidden content goes here — collapsed until the reader opens it.\n:::',
  },
  {
    label: "Timeline",
    source: ":::timeline\n2026 Milestone — what happened.\n2025 Earlier — the year before.\n:::",
  },
  {
    label: "Service cards",
    source:
      ':::cards\n:::card gateway "service-name" "owns: responsibility"\n- pattern\n- pattern\nA sentence describing the service.\n:::\n:::',
  },
  {
    label: "Coverage grid",
    source: ':::grid\n:::gitem "Component"\nWhat it does.\n:::\n:::',
  },
  {
    label: "Design signals",
    source: ':::signals\n:::signal "Decision"\nWhy it was made.\n:::\n:::',
  },
  {
    label: "Build accordion",
    source:
      ':::accordion 1 "Phase title" "subtitle"\n:::decision "Decision"\nThe reasoning.\n:::\n:::',
  },
  {
    label: "Concept tabs",
    source:
      ':::tabs\n:::tab "Tab label"\n:::concept micro "Concept name"\nThe explanation.\n:::\n:::\n:::',
  },
  {
    label: "Communication matrix",
    source: ":::matrix\n| From → To | Protocol | Notes |\n|---|---|---|\n| a → b | gRPC | note |\n:::",
  },
  {
    label: "Section label",
    source: ":::section system architecture\n:::",
  },
  {
    label: "Tech stack grid",
    source: ":::stack\naxum | HTTP API + middleware\ntokio | async runtime\nsqlx | Postgres · runtime-checked queries\n:::",
  },
  {
    label: "Meta pills",
    source: ":::meta-pills\nLanguage | Rust\nStatus | shipping\nInfra | Postgres\n:::",
  },
  {
    label: "Mermaid diagram",
    source: ":::mermaid\ngraph TD\n  A[Client] --> B[Gateway]\n  B --> C[Service]\n  C --> D[(Database)]\n:::",
  },
  {
    label: "Diagram (inline SVG)",
    source:
      ':::diagram\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:300px;">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc-border)"/>\n  <text x="80" y="65" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">source</text>\n  <line x1="140" y1="60" x2="178" y2="60" stroke="var(--faint)" stroke-width="1.5"/>\n  <rect x="180" y="40" width="120" height="40" rx="6" fill="var(--blue-bg)" stroke="rgba(96,165,250,0.3)"/>\n  <text x="240" y="65" text-anchor="middle" fill="var(--blue)" font-family="var(--mono)" font-size="12">output</text>\n</svg>\n:::',
  },
  {
    label: "Diagram sequence (multi-step)",
    source:
      ':::diagram-sequence\n:::step "Step 1"\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:300px;">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc-border)"/>\n  <text x="80" y="65" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">start</text>\n</svg>\n:::\n:::step "Step 2"\n<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:300px;">\n  <rect x="20" y="40" width="120" height="40" rx="6" fill="var(--acc-bg)" stroke="var(--acc-border)"/>\n  <text x="80" y="65" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="12">start</text>\n  <line x1="140" y1="60" x2="178" y2="60" stroke="var(--faint)" stroke-width="1.5"/>\n  <rect x="180" y="40" width="120" height="40" rx="6" fill="var(--blue-bg)" stroke="rgba(96,165,250,0.3)"/>\n  <text x="240" y="65" text-anchor="middle" fill="var(--blue)" font-family="var(--mono)" font-size="12">next</text>\n</svg>\n:::\n:::',
  },
  // ── Portfolio case-study blocks ────────────────────────────────────────────
  // Everything a project page needs, so a new case study is authored entirely in the
  // editor. A `:::hero` also switches the page to the wide portfolio layout.
  {
    label: "Portfolio hero",
    source:
      ':::hero "Rust · Distributed Systems" "Project — [[the accent half]]"\nOne paragraph on what it is and why it was interesting to build.\n---\nLanguage | Rust\nPattern | hexagonal monolith\nInfra | Postgres\n:::',
  },
  {
    label: "Rainbow divider",
    source: ":::rainbow\n:::",
  },
  {
    label: "Communication table",
    source:
      ":::comm-table\ngateway → service | gRPC | grpc | sync request/reply | circuit breaker trips → 503\nservice → worker | async queue | async | outbox + LISTEN/NOTIFY | worker down → jobs persist\n:::",
  },
  {
    label: "Signal list (tagged)",
    source:
      ":::signal-list\n:::sig storage db\nSKIP LOCKED gives lock-free row exclusion without advisory locks.\n:::\n:::sig tradeoff warn\nThe outbox costs a write; dual-write risk costs correctness.\n:::\n:::",
  },
  {
    label: "Case-study footer links",
    source: ":::footer-links\n← All projects | /projects\nGitHub → | https://github.com/you/repo\n:::",
  },
];
