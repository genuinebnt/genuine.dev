## The assistant no longer sends you to admin pages that do not exist

- The assistant sent the owner to an "admin ideas" page that is a 404. Nothing told the model which admin pages exist, and `ui.open_page` accepted any address under /admin (its own example, /admin/library, was a 404 too).
- `frontend/lib/adminPages.ts` is now the one list of admin pages. A test holds it to the folders in `app/admin`; the `ui` contract gives it to the model as a system prompt, `ui.open_page` refuses any other address, and a link to a missing admin page in an answer shows as its words.
