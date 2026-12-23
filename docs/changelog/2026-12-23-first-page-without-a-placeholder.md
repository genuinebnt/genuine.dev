## First page without a placeholder
- A first visit to a public page shows the page as soon as it is there. React held the grey placeholder in front of it for up to 300 ms, whatever had arrived. With a 150 ms trip the slowest tenth of visits to Home see it after 583 ms where it took 888, and Articles after 592 where it took 1,065.
- The placeholder still stands in for a page that is slow to come after a press, now shown by `AppChrome` in the frame of the page to come.
- A post that does not exist answers 404 again. It answered 200, so a search engine could keep it.
