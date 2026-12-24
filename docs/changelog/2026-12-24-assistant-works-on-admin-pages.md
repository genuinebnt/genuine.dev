## The assistant can filter, tick rows and fill in forms on admin pages

- **Lists:** it sets the filters, search and sort of the Library, Images, Trash, Analytics → AI and Speed and the lists in Settings, and ticks rows in the Library, the glossary and the calendar's ideas (`ui.set_filter`, `ui.select_rows`). It presses none of the buttons that act on ticked rows.
- **Forms:** it types into the fields of a settings page (`ui.fill_field`). A filled field is marked, shows what stood there before and has an Undo; the bar says how many changes are the assistant's. Nothing is saved until the owner presses Save (board AssistantForms).
- **Never:** a password or a key, which it is only told exists; a setting kept the moment it changes; the address of a model server and the backup repository, since keys and drafts are sent there. `lib/actions/secretFields.test.ts` holds every form of the site to the mark that says a field is secret.
- ADR 2026-12-24-assistant-fills-in-forms; plan §71.3.
