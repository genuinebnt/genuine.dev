import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "next-env.d.ts"],
  },
  ...nextCoreWebVitals,
  {
    rules: {
      "@next/next/no-page-custom-font": "off",
      // React 19 / eslint-plugin-react-hooks@7 — too strict for localStorage boot,
      // cmd-k reset, and animation init patterns already in the codebase.
      "react-hooks/set-state-in-effect": "off",
      // Same vintage: flags assigning to `window.*` inside a `useEffect` cleanup
      // pair, which is the standard, correct place for exactly this kind of
      // side effect — this codebase already relies on window-global escape
      // hatches for cross-component communication (`window.__setTheme` et al.).
      "react-hooks/immutability": "off",
      // Chrome's scroll methods return a promise, which React would call as the effect's cleanup: the page crashes.
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.name=/^use(Layout)?Effect$/] > ArrowFunctionExpression[expression=true] CallExpression.body[callee.property.name=/^scroll/], CallExpression[callee.name=/^use(Layout)?Effect$/] > ArrowFunctionExpression[expression=true] > ChainExpression > CallExpression[callee.property.name=/^scroll/]",
          message: "Put braces around this effect's body: a scroll call returns a promise, and an effect must return nothing or its cleanup.",
        },
      ],
    },
  },
];

export default eslintConfig;
