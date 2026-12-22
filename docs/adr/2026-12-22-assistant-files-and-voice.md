# Files and voice in the assistant

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the "voice input, dictation" part of AGENT-PLAN §44.4 (2026-12-17); the owner asked for a microphone on 2026-12-22

## Context
The chat took pictures but no model ever saw one: a picture went to the public media library and the model was told its
address. PDFs were refused, text files were squeezed into the 20,000 characters of page context, and the owner, who works
from an iPhone a lot, could only type.

## Decision
**Files.** A message carries up to six files: pictures (5 MB), PDFs (10 MB), text and code (100 KB). They are kept in
`agent_files`, private to the owner, and tied to messages by `agent_turn_files`. The kind is read from the bytes. A run's log
holds a reference (`Part::File`), never the bytes; the model adapter reads them (`FileSource` port) when it calls a provider, and
only for a kind the model takes (`infra::ai::senses`, from rig's model catalogue). Anything else is named to the model with the
words that it was not shown it. The last four messages' files are shown again, so a follow-up works.

**Untrusted.** What is in a file is outside text, like a web page: it is labelled so to the model, and a conversation that has
one is marked (ADR 2026-12-22-outside-text-marks-the-run), so tools that ask once a stranger's words are in play ask from the first call.

**Into a post.** `media.add_attached` copies one attached picture into the media library, with an Undo. It is a T3 tool, so the owner's
Allow is needed in every chat mode, Auto included: from then on anyone with the address can open the picture.

**One-shot asks.** `POST /admin/ai/compose` takes `pictures` (up to two, base64), which are sent and not kept.
`GET /admin/ai/availability` says what the model reads.

**Voice.** The browser records, turns the recording into 16 kHz mono WAV and posts it to `POST /admin/ai/transcribe`. The first
model that hears writes it down: Gemini listens itself, OpenAI has a speech model on the same key, Claude does not take sound. The
owner's glossary, dictionary, tags and titles go along as spellings. The words land in the box to be read and sent by hand. The
recording is not stored or logged on this site.

**Microphone permission** is `microphone=(self)` for the whole site.

## Why
- *Not the browser's own speech recognition:* on iPhone it stops giving results without an error (WebKit bug 321436, open), it
  cannot be told how names are spelled, and it sends the voice to a third party the owner did not choose.
- *Not the media library for attachments:* everything there can be opened by anyone with the address.
- *Not the bytes in the run log:* logs are replayed, exported and kept; a picture would be copied into each.
- *Not `microphone=(self)` on `/admin` only:* a browser keeps the policy of the document it loaded, and moving from the site to the
  admin does not load a new one, so the button would work or not depending on where the visit began. Frames from other sites are
  still refused, and the browser still asks.
- *Not one format per browser:* Safari and Chrome record in different ones, and not every speech model reads both.
- *Not sending the words at once:* a misheard name in a question about a draft wastes a run.
