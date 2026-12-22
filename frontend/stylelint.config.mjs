// Shared parts and the layers written over them: their classes are restyled elsewhere on purpose.
const shared = [
  "_base.scss", "_components.scss", "_density.scss", "_kit.scss", "_motion.scss", "_panels.scss", "_print.scss", "_reading-blocks.scss",
  "_reading-kit.scss", "_responsive.scss", "_sheet.scss", "_skeleton.scss", "_tokens.scss", "_transitions.scss",
];

/** CSS rules behind docs/UI-GUIDELINES.md. Findings from before a rule existed are in stylelint-suppressions.json. */
const config = {
  extends: "stylelint-config-recommended-scss",
  plugins: ["./lint/stylelint-plugin.mjs"],
  rules: {
    "genuine/one-file-per-selector": true,
    "genuine/page-wide-class": [true, { shared }],
    "genuine/grid-track-can-shrink": true,
    "genuine/container-query-variables": true,
    "unit-disallowed-list": [["vh"], { message: "Use dvh or svh: on a phone vh counts the space under the browser's toolbar, which cuts panels off." }],
    // Style preferences, not layout or correctness.
    "scss/operator-no-unspaced": null,
    "scss/comment-no-empty": null,
    "property-no-deprecated": null,
    "declaration-property-value-keyword-no-deprecated": null,
  },
};

export default config;
