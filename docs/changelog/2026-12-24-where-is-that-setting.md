## Ask the assistant where something is

- "Where do I change the monthly cap?" now gets the exact row: the assistant finds every page, single setting and editor block by name or by what people call it, with the address that opens it. Before, it knew the pages but not what is on them.
- The list is written from the code that draws those screens, and a test fails when it is behind (`frontend/lib/admin/places.ts`).
