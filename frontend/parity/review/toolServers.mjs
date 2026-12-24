const tool = (name, description, asks = false) => ({ name, called: `server.${name}`, description, asks });
const server = (id, name, title, note, more) => ({ id, name, title, note, url: `https://${name}.example.org/mcp`, token_hint: null, suggested: false, detail: [], ...more });

/** Tool servers in each of the ways one can stand, and what one offers when it is asked. */
export const TOOL_SERVERS = {
  "/api/admin/agent/servers/look": {
    server: "Paper index",
    tools: [
      { name: "find_papers", description: "Finds papers by title, author or a few words of what they are about, and gives the first twenty with their year and their identifier.", reads_only: true, seen: "a", unusable: null },
      { name: "get_references", description: "Lists what a paper refers to.", reads_only: true, seen: "b", unusable: null },
      { name: "add_to_a_shared_reading_list", description: "Adds a paper to a reading list others can see.", reads_only: false, seen: "c", unusable: null },
      { name: "raw", description: "", reads_only: false, seen: "d", unusable: "The server does not say what it takes." },
    ],
  },
  "/api/admin/agent/servers": [
    server("1", "papers", "Paper index", "Finding papers and what they refer to.", {
      state: "ready",
      token_hint: "9f2c",
      tools: [tool("find_papers", "Finds papers."), tool("add_to_a_shared_reading_list", "Adds a paper.", true)],
    }),
    server("2", "crates", "Crate search", "", { state: "changed", detail: ["search_crates"], tools: [tool("search_crates", "Finds a crate.")] }),
    server("3", "weather", "Weather", "", { state: "unavailable", detail: ["the server answered with status 503"], tools: [tool("today", "Today's weather.")] }),
    server("4", "standards", "Standards library", "Looking up the wording of an RFC.", { state: "suggested", suggested: true, tools: [] }),
  ],
};
