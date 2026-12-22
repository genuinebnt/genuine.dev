## Page changes move (motion, part 1)
- The old page fades out as the new one comes in, under a header that stays put (M126). Frame pages (Home, Articles, Series, Topics, Wiki) had no page change at all before.
- A clicked title grows into the headline of the post, series, topic or wiki page it opens (M68). A post's loading screen shows that title at once, in a skeleton shaped like the post page (the old one squeezed the article into the left rail).
- Switching light and dark opens as a circle from the button (M80).
- A page that takes over 300 ms gets a thin line along the top (M163).
- The header draws its bottom edge once the page is scrolled under it (M167), and `<details>` blocks open and close instead of jumping (M139).
- All of it follows Settings → Reading and motion and Reduce motion, and does nothing extra in browsers without view transitions.
