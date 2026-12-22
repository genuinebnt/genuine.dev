## The editor's title and summary stay whole
- The title, summary and promise lines are sized by CSS (`field-sizing: content`), so they grow when a docked assistant or a panel narrows the column. Their height was measured by script only when the text changed, which left the last words cut off.
