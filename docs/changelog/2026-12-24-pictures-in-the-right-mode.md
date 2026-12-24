## Pictures and icons are in the reader's mode from the first moment

- Settings > Festivals drew its pictures dark first and changed them to light once the page had started, and the header did the same with its moon and sun. The server cannot know the mode, so both are now in the page and the stylesheet shows the right one (`when-light`, `when-dark`, `ModePicture`). The hidden picture is never downloaded.
- `useLightMode` answers right away when a page is opened from another one, and is now for words only.
- The preview on Settings > Appearance waits for the browser's own look instead of showing the dark theme first.
- The layout check fails a light page that asks for a dark picture.
