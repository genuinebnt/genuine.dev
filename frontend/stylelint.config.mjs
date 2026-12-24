// Shared parts: other files may restyle their classes in place, but not declare one of the same name.
const kits = ["_base.scss", "_components.scss", "_fill-bar.scss", "_kit.scss", "_menu.scss", "_panels.scss", "_reading-blocks.scss", "_reading-kit.scss", "_sheet.scss", "_skeleton.scss", "_theme.scss", "_tokens.scss"];
// Written over the other files on purpose.
const layers = ["_density.scss", "_motion.scss", "_phone-article.scss", "_phone-explore.scss", "_phone-home.scss", "_phone-look.scss", "_phone-reader.scss", "_phone-series.scss", "_phone-shell.scss", "_phone-wiki.scss", "_print.scss", "_responsive.scss", "_transitions.scss"];
// Classes that two files style and that are one component in both, each checked by hand. A name goes here only when
// the second file adjusts the first one's component; two components that share a name get two names.
const adjusted = [
  "ab-btn", "ag-ans", "ag-cnt", "ag-ia", "ag-ia-corner", "ag-tw", "ans-mt", "ans-pv", "ans-whole", "at-reply-form", "cb", "ct-ideas", "diagram-wrap", "dock", "ea-bulk", "ea-card", "ed-pop", "ed-scrim", "ed-toasts", "editor-fullbleed", "fig-strip", "fl-h", "fl-x", "fmed", "ft2", "ft2-nl", "gr-wrap", "hd-cta", "hdr", "hdr-spacer", "ProseMirror", "heading-anchor", "k-fill", "k-line", "lb-menu", "lb-ph-more", "like", "ls-play", "math-block", "nlp", "page", "prose", "pvw", "px", "rdbar", "rdl", "rdl-fab", "rdl-listen", "rdl-panel", "reels", "set-btn", "sp-veil", "tc-ix-row",
];

/** CSS rules behind docs/UI-GUIDELINES.md. Findings from before a rule existed are in stylelint-suppressions.json. */
const config = {
  extends: "stylelint-config-recommended-scss",
  plugins: ["./lint/stylelint-plugin.mjs"],
  rules: {
    "genuine/one-file-per-selector": true,
    "genuine/page-wide-class": [true, { kits, layers, adjusted }],
    "genuine/grid-track-can-shrink": true,
    "genuine/container-query-variables": true,
    "genuine/no-copied-block": true,
    "unit-disallowed-list": [["vh"], { message: "Use dvh or svh: on a phone vh counts the space under the browser's toolbar, which cuts panels off." }],
    "declaration-property-value-disallowed-list": [{ clip: ["/rect/"], "clip-path": ["/inset\\(50%/"] }, { message: "Words only a screen reader gets: use .k-spoken, or @include spoken-only." }],
    // Style preferences, not layout or correctness.
    "scss/operator-no-unspaced": null,
    "scss/comment-no-empty": null,
    "property-no-deprecated": null,
    "declaration-property-value-keyword-no-deprecated": null,
  },
};

export default config;
