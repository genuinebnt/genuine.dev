## A failed request says so in plain words

- Screens of the assistant and the editor showed whatever a caught error said, so a dropped connection read "Failed to fetch". They now say that the server could not be reached, and keep the server's own sentence when it sent one (`lib/failureWords.ts`).
- ESLint fails a component that shows `error.message` itself. The editor's files had also lost the rule about scroll calls in effects, because a later block replaces the options of an earlier one; both blocks now list every rule.
- The pull request template and CLAUDE.md ask a new editor or assistant control to register its action.
