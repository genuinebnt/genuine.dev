import { fieldProps } from "@/lib/fieldKinds";
import SearchPanel from "@/components/ui/SearchPanel";
import type { DiscoverState } from "../../lib/discover";

/**
 * The question box. A plain GET form: asking works before any script loads,
 * and the answer is a URL that can be shared.
 */
export function QuestionBox({ state }: { state: DiscoverState }) {
  return (
    <SearchPanel accent="var(--fnc)" action="/discover" method="get">
      <input {...fieldProps("chat")}
        name="q"
        defaultValue={state.question ?? ""}
        placeholder="Ask a question, or pick a page"
        aria-label="Ask or pick a page"
        maxLength={300}
      />
      {state.k !== 5 && <input type="hidden" name="k" value={state.k} />}
      {state.mode !== "passages" && <input type="hidden" name="mode" value={state.mode} />}
    </SearchPanel>
  );
}
