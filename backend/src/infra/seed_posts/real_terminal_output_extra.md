
:::section how it works
:::

## What the fence actually receives

A terminal does not store colour. It stores text with control sequences mixed in, and the terminal
emulator turns those into colour as it draws. Capture the bytes and you have captured the colour.

:::diagram-sequence
:::step "The compiler writes escape codes into its output, but only when it believes a terminal is listening"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg">
<rect x="20" y="50" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="100" y="76" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">cargo build</text>
<text x="100" y="96" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="11">--color=always</text>
<rect x="240" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="320" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">bytes on a pipe</text>
<rect x="460" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="540" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the post</text>
<text x="320" y="145" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">without the flag, a pipe gets plain text</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 238" xmlns="http://www.w3.org/2000/svg" role="img">
<rect x="76" y="4" width="220" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="25" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">cargo build</text>
<text x="186" y="43" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">--color=always</text>
<rect x="76" y="76" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">bytes on a pipe</text>
<rect x="76" y="148" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="178" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the post</text>
<text x="186" y="224" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">without the flag, a pipe gets plain text</text>
</svg>
:::
:::step "The bytes keep every escape sequence, so nothing is lost on the way to the file"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg">
<rect x="20" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="100" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo build</text>
<rect x="240" y="50" width="160" height="60" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2"/>
<text x="320" y="76" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">ESC[1m ESC[31m</text>
<text x="320" y="96" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">error[E0502]</text>
<rect x="460" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="540" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the post</text>
<text x="320" y="145" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">1 is bold, 31 is red, 0 puts it all back</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 238" xmlns="http://www.w3.org/2000/svg" role="img">
<rect x="76" y="4" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo build</text>
<rect x="76" y="76" width="220" height="50" rx="8" fill="var(--acc-bg)" stroke="var(--acc)" stroke-width="2" />
<text x="186" y="97" text-anchor="middle" fill="var(--acc)" font-family="var(--mono)" font-size="13">ESC[1m ESC[31m</text>
<text x="186" y="115" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">error[E0502]</text>
<rect x="76" y="148" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="178" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">the post</text>
<text x="186" y="224" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">1 is bold, 31 is red, 0 puts it all back</text>
</svg>
:::
:::step "The renderer maps each colour number to a theme token, so the same post is legible in light and dark"
<svg viewBox="0 0 640 170" xmlns="http://www.w3.org/2000/svg">
<rect x="20" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="100" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo build</text>
<rect x="240" y="50" width="160" height="60" rx="8" fill="none" stroke="var(--line)"/>
<text x="320" y="84" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">31 → --bad</text>
<rect x="460" y="50" width="160" height="60" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2"/>
<text x="540" y="84" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">themed spans</text>
<text x="320" y="145" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="12">no hex colour is ever written into the post</text>
</svg>
<svg data-for="phone" viewBox="0 0 372 238" xmlns="http://www.w3.org/2000/svg" role="img">
<rect x="76" y="4" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="34" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">cargo build</text>
<rect x="76" y="76" width="220" height="50" rx="8" fill="none" stroke="var(--line)" />
<text x="186" y="106" text-anchor="middle" fill="var(--dim)" font-family="var(--mono)" font-size="13">31 → --bad</text>
<rect x="76" y="148" width="220" height="50" rx="8" fill="var(--fnc-bg)" stroke="var(--fnc)" stroke-width="2" />
<text x="186" y="178" text-anchor="middle" fill="var(--fnc)" font-family="var(--mono)" font-size="13">themed spans</text>
<text x="186" y="224" text-anchor="middle" fill="var(--fg)" font-family="var(--mono)" font-size="13">no hex colour is ever written into the post</text>
</svg>
:::
:::

:::mermaid
graph LR
  A[Compiler] -->|escape codes| B[ansi fence]
  B --> C[Renderer]
  C -->|theme tokens| D[Light theme]
  C -->|theme tokens| E[Dark theme]
  C -->|codes removed| F[Copy button]
:::

:::cards
:::card blue "Paraphrase" "owns: your memory"
- lossy
You remember the gist of the error, and the reader cannot search for it.
:::
:::card amber "Screenshot" "owns: pixels"
- not selectable
Exact, but it cannot be copied, read aloud or restyled.
:::
:::card green "ANSI fence" "owns: the bytes"
- selectable
- themed
Exact, copyable as plain text, and it follows the reader's theme.
:::
:::

:::tabs
:::tab "Capture"
:::concept rust "Cargo"
Pass --color=always, then redirect both streams with 2>&1 so the diagnostics are not lost.
:::
:::concept perf "Other tools"
Most command line tools have a flag or an environment variable that forces colour into a pipe.
:::
:::
:::tab "Paste"
:::concept micro "Keep the escapes"
Copy from the captured file, not from the terminal window. The window has already turned codes into colour.
:::
:::
:::

:::accordion 1 "Before you publish output" "three checks" acc open
:::decision Look for secrets
Build logs often carry absolute paths, user names, host names and sometimes tokens. Read every line first.
:::
:::decision Cut, but say so
A trimmed log is fine when the cut is marked. A silently edited one is worse than a paraphrase.
:::
:::decision Keep the command
Show the command that produced the output, so a reader can try it.
:::
:::

:::matrix
| Code | Meaning | Where you see it |
|---|---|---|
| 0 | reset everything | end of each coloured run |
| 1 | bold | headings of a diagnostic |
| 31 | red | errors |
| 32 | green | passing tests |
| 33 | yellow | warnings and retries |
| 34 | blue | file locations |
:::

:::callout info "A flaky line is information"
The test run above shows one retry before it passes. Cleaning that line away would hide the one thing
worth investigating next.
:::

:::timeline
1 | Reproduce | run the command again so the output is current
2 | Capture | force colour and keep both streams
3 | Trim | remove secrets and mark what you cut
4 | Publish | paste into an ansi fence and preview both themes
:::

:::icon-cards
terminal | Exact | The reader sees the same words you saw.
shield | Safe | Read the log for secrets before it leaves your machine.
book | Searchable | An error code in real text can be found again.
:::
