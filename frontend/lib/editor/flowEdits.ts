import type { FlowEdit, FlowSpec } from "./renderWasm";

/**
 * A change to a `:::flow` in words. On its own, away from the asking in `askFlow`, because the assistant's cards say it on every page
 * and the asking brings the whole list of blocks with it.
 */

export const labels = (spec: FlowSpec) => (id: string) => spec.nodes.find((node) => node.id === id)?.label ?? id;

/** One line of a proposal, in the words beside its tick. `before` is the drawing it changes and `after` the one with everything made. */
export function describeEdit(edit: FlowEdit, before: FlowSpec, after: FlowSpec): string {
  const old = labels(before);
  const name = (id: string) => (after.nodes.some((node) => node.id === id) ? labels(after)(id) : old(id));
  switch (edit.do) {
    case "add":
      return `Add a box, “${edit.label}”`;
    case "rename":
      return `Rename “${old(edit.id)}” to “${edit.label}”`;
    case "colour":
      return `Give “${name(edit.id)}” another colour`;
    case "remove": {
      const arrows = before.edges.filter((edge) => edge.from === edit.id || edge.to === edit.id).length;
      return `Take out “${old(edit.id)}”${arrows === 0 ? "" : arrows === 1 ? " and its arrow" : ` and its ${arrows} arrows`}`;
    }
    case "connect":
      return `Add ${edit.dashed ? "a dashed arrow" : "an arrow"} from ${name(edit.from)} to ${name(edit.to)}${edit.label ? `, “${edit.label}”` : ""}`;
    case "disconnect":
      return `Take out the arrow from ${name(edit.from)} to ${name(edit.to)}`;
    case "relabel":
      return edit.label.trim() ? `Write “${edit.label}” on the arrow from ${name(edit.from)} to ${name(edit.to)}` : `Take the words off the arrow from ${name(edit.from)} to ${name(edit.to)}`;
    case "box": {
      const inside = edit.around.map((id) => `“${name(id)}”`);
      const listed = inside.length > 1 ? `${inside.slice(0, -1).join(", ")} and ${inside.at(-1)}` : inside.join("");
      return `Draw a box round ${listed}, “${edit.name}”`;
    }
    case "unbox":
      return `Take away the box “${edit.name}”`;
    case "about":
      return "Describe the change for a reader who cannot see it";
    case "direction":
      return edit.direction === "down" ? "Lay it out from top to bottom" : "Lay it out from left to right";
    case "steps":
      return edit.steps.length === 0 ? "Take its steps away" : edit.steps.length === 1 ? "Tell it in one step" : `Tell it in ${edit.steps.length} steps, with a Play button`;
    case "follow":
      return edit.on ? "Keep it in view while its steps are read as text" : "Let readers play it with a Play button";
  }
}
