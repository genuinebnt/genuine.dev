/**
 * The site as it is on a day with no festival, so a check finds the same page in December as in June. A check of the
 * drawings themselves asks for one in the address (`/?festival=christmas`), which wins over this.
 */
export const plainSite = (context) =>
  context.addInitScript(() => {
    try {
      sessionStorage.setItem("festivalPreview", "none");
    } catch { /* a page without storage */ }
  });
