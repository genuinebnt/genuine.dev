import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import genuine from "./lint/eslint-plugin.mjs";

/* A later block replaces the options of `no-restricted-syntax`, it does not add to them, so each block lists every rule of its files. */

/** Chrome's scroll methods return a promise, which React would call as the effect's cleanup: the page crashes. */
const SCROLL_IN_EFFECT = {
  selector: "CallExpression[callee.name=/^use(Layout)?Effect$/] > ArrowFunctionExpression[expression=true] CallExpression.body[callee.property.name=/^scroll/], CallExpression[callee.name=/^use(Layout)?Effect$/] > ArrowFunctionExpression[expression=true] > ChainExpression > CallExpression[callee.property.name=/^scroll/]",
  message: "Put braces around this effect's body: a scroll call returns a promise, and an effect must return nothing or its cleanup.",
};

/** A caught error is shown through one function, so "Failed to fetch" and faults of the code never reach the screen (docs/AGENT-PLAN.md §56). */
const RAW_ERROR_ON_SCREEN = {
  selector: "ConditionalExpression[test.operator='instanceof'][test.right.name='Error'] > MemberExpression.consequent[property.name='message']",
  message: "Use failureWords(error, …) from lib/failureWords: a browser's own error message is not written for the reader.",
};

/** While the server renders, `API` is an address only the server can reach (`http://backend:3001`), and hydration does not correct a link. */
const SERVER_ADDRESS_IN_MARKUP = {
  selector: "JSXAttribute[name.name=/^(href|src|srcSet|poster|action)$/] Identifier[name='API'], TemplateLiteral[expressions.0.name='API']:not(JSXAttribute *):has(TemplateElement[value.raw=/[.](xml|atom|json)$/])",
  message: "Use BROWSER_API from lib/apiBase for an address a reader follows: API is the server's own address while the page is rendered.",
};

/** One way to copy and one to keep listeners, so a refused copy is always said and a store is written once. */
const SHARED_HELPERS = [
  {
    selector: "MemberExpression[object.property.name='clipboard'][property.name='writeText']",
    message: "Use copyText or copyWithToast from lib/copyCheck, or useCopied from components/ui/useCopied for a button: a refused copy must not pass in silence.",
  },
  {
    selector: "NewExpression[callee.name='Set'] > TSTypeParameterInstantiation > TSFunctionType",
    message: "Use createListeners from lib/listeners for the listeners of a shared value.",
  },
  {
    selector: "Literal[value=86400000], BinaryExpression[operator='*'][right.value=1000][left.right.value=60][left.left.right.value=60]:matches([left.left.left.value=24], [left.left.left.right.value=24])",
    message: "Use DAY_MS from lib/dates.",
  },
  {
    selector: "CallExpression[callee.property.name='padStart'][callee.object.callee.name='String'][arguments.0.value=2]",
    message: "Use twoDigits from lib/dates.",
  },
  {
    // An iPhone sends no mouse events for a tap on plain page, so what listens for them stays open there.
    selector:
      "CallExpression[callee.object.name=/^(document|window)$/][callee.property.name='addEventListener'][arguments.0.value='mousedown'], JSXAttribute[name.name='onMouseDown'] CallExpression[callee.name=/^((on)?(close|cancel|dismiss)|set[A-Z]\\w*Open)$/i]",
    message: "Close on a press outside with useDismiss, useFloatingMenu or onOutsidePress, and a dialog with Scrim (docs/UI-GUIDELINES.md).",
  },
];

/** The handlers of the workspace itself, which holds the layout; everything else in the editor is held by `genuine/edits-run-actions`. */
const LAYOUT_IN_HANDLER = {
  selector: "JSXAttribute[name.name=/^on[A-Z]/] CallExpression[callee.name='dispatchLayout']",
  message: "Run an action from lib/actions instead of changing the layout in an event handler.",
};

/** @type {import("eslint").Linter.Config[]} */
const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "next-env.d.ts"],
  },
  ...nextCoreWebVitals,
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "lib/plural.ts"],
    plugins: { genuine },
    rules: { "genuine/no-copied-function": "error", "genuine/use-plural": "error", "genuine/drawn-icons": "error", "genuine/one-error-line": "error" },
  },
  { files: ["components/ui/ErrorNote.tsx"], rules: { "genuine/one-error-line": "off" } },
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
      "no-restricted-syntax": ["error", SCROLL_IN_EFFECT, SERVER_ADDRESS_IN_MARKUP, ...SHARED_HELPERS],
    },
  },
  {
    files: ["components/**/*.{ts,tsx}", "lib/agent/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", SCROLL_IN_EFFECT, SERVER_ADDRESS_IN_MARKUP, ...SHARED_HELPERS, RAW_ERROR_ON_SCREEN] },
  },
  {
    files: ["components/editor/**/*.tsx"],
    rules: { "no-restricted-syntax": ["error", SCROLL_IN_EFFECT, SERVER_ADDRESS_IN_MARKUP, ...SHARED_HELPERS, RAW_ERROR_ON_SCREEN, LAYOUT_IN_HANDLER] },
  },
  {
    // The session loads documents and merges what was saved elsewhere, and an extension is what the editor itself does with a key or a paste.
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "components/editor/extensions/**", "components/editor/useEditorSession.ts"],
    plugins: { genuine },
    rules: { "genuine/edits-run-actions": "error" },
  },
  {
    // Where the shared helpers are written, tests that stand in for the browser's clipboard, and scripts, which Node runs without the app's TypeScript.
    files: ["lib/copyCheck.ts", "lib/dates.ts", "lib/listeners.ts", "**/*.test.{ts,tsx}", "**/*.mjs"],
    rules: { "no-restricted-syntax": ["error", SCROLL_IN_EFFECT, SERVER_ADDRESS_IN_MARKUP] },
  },
];

export default eslintConfig;
