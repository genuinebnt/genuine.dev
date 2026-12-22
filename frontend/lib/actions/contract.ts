import { ACTIONS } from "./registry";

/**
 * The `ui` domain contract the backend registers, made from the actions that have an assistant tool
 * (`backend/src/infra/agent/domains/ui/domain.json`). A test keeps the file in step; `UPDATE_GENERATED=1 npx vitest run lib/actions`
 * writes it.
 */
export function uiContract() {
  return {
    format: "agent-domain/1.2",
    domain: "ui",
    version: 1,
    description: "Look at the page the owner has open, move around the editor and take them to another admin page; the browser runs these, never the server",
    tools: ACTIONS.flatMap(({ action }) => {
      if (!action.agent) return [];
      const { tool, title, description, input } = action.agent;
      return [
        {
          name: tool,
          title,
          description,
          tier: action.tier,
          // A preference change is a change, so Ask mode withholds it; a look is a read.
          effect: action.tier === "T0" ? "read" : "propose",
          audiences: ["admin"],
          input_schema: input ?? action.input,
          bind: { kind: "client", action: action.id },
        },
      ];
    }),
  };
}
