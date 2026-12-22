## The editor no longer crashes in current Chrome
- The row of open documents scrolls the current tab into view from an effect written as an arrow body, so it returned whatever `scrollIntoView` answered. Current Chrome answers with a Promise, React called it as the effect's cleanup, and the whole editor fell to the error page (`destroy is not a function`). The effect now has braces.
