## Drop unused Start a post rules
- Removed `.sp-tag`, `.sp-mark`, `.sp-tabs` and `.sp-dec` from `_start-post.scss`: no component renders them, and the `parity:legacy` check on master failed on them. `.ab-chips` is now rendered by the capture dialog.
