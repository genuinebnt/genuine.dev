# A code project's output and files on a phone

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
On a phone, Run in a code project looked as if nothing had happened: the output was put under the code and the steps, a screen below the
button. In the expanded view it was nowhere. The list of files was positioned inside its block, so it moved with the page, was cut by the
block, and lay under the reading bar.

## Decision
- On a narrow block the output stands between the header with Run and the code. In the expanded view it is a fourth part beside Code, Files
  and Steps, there only while there is output, and shown when it arrives. `runnableBlocks` tells the project with one event
  (`lib/codeProject/output.ts`); a line named in the output leads back to the code.
- The file list is a `popover="manual"` that stays in its block's markup (`lib/codeProject/filesSheet.ts`): the browser's top layer fixes
  it to the screen, and the block's own handlers and styles still reach it. It closes with a pull, like every other sheet.
- The header keeps Run, options and expand. Everything else it does is in words in the options menu.

## Why
- **Scrolling the page to the output** would take the reader away from the code they ran.
- **Moving the sheet to `<body>`**, or making it a React sheet, would cut it off from the block's delegated events and scoped styles.
- **`:has()` on `<html>`** to hold the page still cost half a second of style work on a long article. The script sets a class.
