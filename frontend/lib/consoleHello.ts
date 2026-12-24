import { featureIsOn } from "./siteFeatures";

/** A word for whoever opens the console to see how the site is made. */
export function helloConsole(brand: string): void {
  const colours = getComputedStyle(document.documentElement);
  const accent = `color:${colours.getPropertyValue("--acc")};font-weight:700`;
  const key = `color:${colours.getPropertyValue("--grn")}`;
  const plain = "";
  const words = `%c${brand}%c  Rust behind, React in front.\nYou read the source. Good.\nPress %c?%c for the keys`;
  if (featureIsOn("guestbook")) console.log(`${words}, or say hello at %c/guestbook%c.`, accent, plain, key, plain, key, plain);
  else console.log(`${words}.`, accent, plain, key, plain);
}
