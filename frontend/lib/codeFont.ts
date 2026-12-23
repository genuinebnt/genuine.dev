/**
 * Has the font of code ready before a page needs it. React holds a page back, up to half a second and with the old one standing still,
 * while a font its text asks for is on the way; the letters of code are the ones a list of posts does without and a post needs.
 */
export function askForCodeFont() {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--mono-code");
  void document.fonts?.load(`1em ${family}`).catch(() => undefined);
}
