## Images: every upload, where it is shown, and what nothing uses

- **Library → Images** (`/admin/images`) lists every upload with its size, its dimensions and how many places show it; find by name, address or prompt, sort by size, and pick several to move to the Trash. Nothing in the admin showed uploads outside a post before.
- An open image lists each place that shows it, with the block and whether it has alt text (`GET /admin/media/uses`). Open goes to that block: `/admin/edit/{slug}?show=` now opens a post on an image or on some of its words.
- "Unused" now means nothing mentions it at all. An older version, unpublished changes, words set aside and the Trash all count, so restoring one never shows a broken picture. The list reads the addresses out of each text once instead of looking for every upload in every text.
