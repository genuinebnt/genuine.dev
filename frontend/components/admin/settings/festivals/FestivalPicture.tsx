import type { ReactNode } from "react";
import type { Festival } from "../../../../lib/festivals";

/** One flat picture for each festival, in the colours of its own drawings. */
const PICTURE: Record<Festival, ReactNode> = {
  christmas: (
    <>
      <path d="M20 5.5a2 2 0 1 1 1.9-2.6" stroke="#c9a04e" strokeWidth="1.2" />
      <rect x="17" y="6" width="6" height="4" rx="1" fill="#d9ac58" />
      <circle cx="20" cy="20.5" r="11" fill="#c9474f" />
      <path d="M28.500 13.500A11 11 0 0 1 12 28.200A12 12 0 0 0 28.500 13.500Z" fill="#8e2b35" />
      <path d="M9.400 18.500Q20 22.500 30.600 18.500M9.600 23.500Q20 27.500 30.400 23.500" stroke="#fff3e2" />
      <path
        d="M20 21.600l1.500 2-1.500 2-1.500-2ZM14 20.800l1.300 1.900-1.300 1.900-1.300-1.900ZM26 20.800l1.300 1.900-1.300 1.900-1.300-1.900Z"
        fill="#fff3e2"
      />
      <path d="M12.600 16.600Q13.800 13.600 16.600 12.600" stroke="#f2b4b0" strokeWidth="1.5" />
    </>
  ),
  new_year: (
    <>
      <g strokeWidth="1.5">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 30} 20 16)`} d={i % 2 ? "M20 10.500V6.500" : "M20 9V3.500"} stroke={["#e8bd68", "#d98a78", "#9db6e0"][i % 3]} />
        ))}
      </g>
      <circle cx="20" cy="16" r="1.6" fill="#f6e0a8" />
      <path d="M20 21V33" stroke="#8a8f9c" strokeWidth="1.1" strokeDasharray="1.5 2.4" />
      <g fill="#e8bd68">
        <circle cx="9" cy="27" r="1" />
        <circle cx="31" cy="29" r="1" />
      </g>
    </>
  ),
};

export const FestivalPicture = ({ festival }: { festival: Festival }) => (
  <svg viewBox="0 0 40 36" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PICTURE[festival]}
  </svg>
);
