import type { DiscoverState } from "../../lib/discover";

/**
 * The question box. A plain GET form: asking works before any script loads,
 * and the answer is a URL that can be shared.
 */
export function QuestionBox({ state }: { state: DiscoverState }) {
  return (
    <form className="dsc-qbox" action="/discover" method="get" role="search">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
      <input
        name="q"
        className="dsc-q"
        defaultValue={state.question ?? ""}
        placeholder="Ask a question, or pick a page"
        aria-label="Ask or pick a page"
        maxLength={300}
        autoComplete="off"
      />
      {state.k !== 5 && <input type="hidden" name="k" value={state.k} />}
      {state.scope === "all" && <input type="hidden" name="scope" value="all" />}
      {state.mode !== "passages" && <input type="hidden" name="mode" value={state.mode} />}
      <button className="k-btn go dsc-find" type="submit">
        Find
      </button>
    </form>
  );
}
