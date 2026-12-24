## An open menu stays on the side it opened on

- A menu that opened above its button jumped below it as soon as the page scrolled enough to make room there. It stays above now for as long as it fits (`placeMenu`, `components/editor/Popover.tsx`). Found by the layout check in the editor's topic picker on a phone.
