## The editor opens again in current Chrome
- The effect that scrolls the open document tab into view returned what `scrollIntoView` returned. Newer Chrome returns a promise there, React called it as the cleanup, and the editor showed the error page.
