## Files and voice in the assistant
- The assistant sees what is attached: pictures, PDFs, text and code go to the model itself. Before, a picture was put in the public media library and the model was given its address. Attachments are now private to the conversation and deleted with it (`agent_files`, `agent_turn_files`).
- `media.add_attached` puts an attached picture into the media library when the owner allows it, so it can still be placed in a draft; Undo takes it out again unless a page shows it.
- A conversation with a file counts as holding outside text, so changes a stranger's words could have steered ask first.
- A microphone beside Send: speak, check the words, send. Gemini or OpenAI writes them down with the site's own spellings; the recording is kept nowhere. `Permissions-Policy` now allows the microphone for this site.
- Large photos are made smaller in the browser, which also removes the place they were taken.
- `POST /admin/ai/compose` takes up to two `pictures`, and `GET /admin/ai/availability` says what the model reads and who listens.
- Regenerate and Retry send the files that went with the question; taking a queued message back brings its files and posts back too.
- The routine buttons on the Assistant page sit in even columns when the page is narrow, instead of wrapping raggedly.
