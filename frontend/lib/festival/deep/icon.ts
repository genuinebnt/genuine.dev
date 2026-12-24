import { round, type Icon } from "../icon";

export const deepIcon: Icon = [
  // A dome on the sea floor, with bubbles over it.
  { d: "M5 27.5A15 15 0 0 1 35 27.5Z", fill: "#7fd0d8", line: "#2c7f92", width: 1.6 },
  { d: "M11 27.5V21h5.5V27.5ZM17.8 27.5V17h5V27.5ZM24 27.5V20.5h5V27.5Z", fill: "#256a80" },
  { d: "M13.7 23.7v.2M20.3 20v.2M20.3 24v.2M26.5 23.5v.2", line: "#ffdf8c", width: 2.2 },
  { d: "M3 30.5H37", line: "#2c7f92", width: 3.4 },
  { d: round(28.5, 5.5, 2.6) + round(33, 10.5, 1.6), line: "#4fb4c4", width: 1.5 },
];
