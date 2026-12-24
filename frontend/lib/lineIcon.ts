import { MENU_ICONS, type MenuIconName } from "../components/ui/menuIcons";

const SVG = "http://www.w3.org/2000/svg";

/** The site's line drawings (components/ui/LineIcon.tsx) for the code project, which builds its own elements. */
export function lineIcon(name: MenuIconName, size = 16): SVGSVGElement {
  const icon = document.createElementNS(SVG, "svg");
  const look = { class: "k-ico", viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
  for (const [key, value] of Object.entries(look)) icon.setAttribute(key, String(value));
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", MENU_ICONS[name]);
  icon.append(path);
  return icon;
}
