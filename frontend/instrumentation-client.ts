/** Next calls this as each route change starts, before anything renders; a `popstate` listener of ours would run only after the new page is in place. */
export { noteTransition as onRouterTransitionStart } from "./lib/visitTrail";
