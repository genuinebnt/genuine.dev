import { ADMIN_PAGES } from "../adminPages";
import "./editor";
import { allActions } from "./registry";

/**
 * The `ui` domain contract the backend registers, made from the actions that have an assistant tool and the list of admin pages
 * (`backend/src/infra/agent/domains/ui/domain.json`). A test keeps the file in step; `UPDATE_GENERATED=1 npx vitest run lib/actions`
 * writes it.
 */
export function uiContract() {
  const pages = ADMIN_PAGES.map((page) => `- ${page.path}: ${page.shows}`).join("\n");
  return {
    format: "agent-domain/1.2",
    domain: "ui",
    version: 1,
    description: "Look at the page the owner has open, move around the editor, take them to another admin page, filter and tick rows of its list and fill in its form; the browser runs these, never the server",
    prompts: [
      {
        name: "admin-pages",
        kind: "system",
        text: `Admin pages. The admin has these pages and no others. When you point the owner to a page, copy one of these addresses, and never make one up from the name of a thing or a tool:\n${pages}`,
        audiences: ["admin"],
      },
    ],
    tools: allActions().flatMap(({ action }) => {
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
