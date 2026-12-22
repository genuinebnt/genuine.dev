## Wiki search looks and works like Discover's

- The Wiki shelf and Discover now draw one shared `SearchPanel` (`components/ui/SearchPanel.tsx`): the tall tinted field with a Find button, each in its page's accent. The Wiki's own thinner filter bar is deleted.
- Wiki keeps its live filtering and the `/` shortcut. Find (or Enter) opens the best matching page: an exact title first, then a title that holds the query, then any match.
- Board `WikiIndex` draws the same panel, so later parity work does not bring the old bar back.
