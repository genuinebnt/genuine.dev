## Errors, the assistant's loader and "Turn into" look the same everywhere

- **One loader.** ⌘K showed "Thinking" with no clock or steps, whatever the assistant was doing. It now draws the chat's own line: what it is doing, for how long, and the steps it took, also when it waits for a turn or for your yes.
- **Stopped and failed answers in ⌘K** were bare red text. They have the chat's message, with why, and Ask again or Change the question.
- **Every ⌘K command has its own drawing.** All "Go to" rows shared one.
- **One line for what went wrong** (`ErrorNote`), in about 130 places that each had their own red text. A lint rule keeps new ones to it.
- **A list that did not load says so.** Glossary, Security, Publishing, History, Screens, Tags and Insights said "nothing yet" or stayed empty when the server failed. They say what could not be loaded, with Try again.
- **Server errors are whole sentences.** "internal error" and "a title needs a letter or digit" reached the screen as they are in the code; the server now words every one as a sentence in one place, and says what to do when it failed itself.
- **The browser's own bubble is gone from forms.** An empty or half-typed field is said in the site's own note above it (`InvalidField`).
- **"Turn into"** on the bar above a block has the menu's rows with whole names, opens where there is room, offers no shape twice, and shows the preview in its own place with Back.
- **Tools and Make block** over selected words no longer cut their hints or their last rows off.
- **Small notices and check marks** are drawn, not typed characters.
