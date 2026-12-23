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
      <path d="M20 21.600l1.500 2-1.500 2-1.500-2ZM14 20.800l1.300 1.900-1.300 1.900-1.300-1.900ZM26 20.800l1.300 1.900-1.300 1.900-1.300-1.900Z" fill="#fff3e2" />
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
  winter: (
    <>
      <g stroke="#a9c4e6" strokeWidth="1.5">
        {[0, 60, 120, 180, 240, 300].map((turn) => (
          <path key={turn} transform={`rotate(${turn} 20 18)`} d="M20 18V4.5M20 9.5L16.8 6.6M20 9.5L23.2 6.6M20 13.6L17.8 11.5M20 13.6L22.2 11.5" />
        ))}
      </g>
      <circle cx="20" cy="18" r="1.5" fill="#dbe8f8" />
    </>
  ),
  lunar_new_year: (
    <>
      <path d="M20 2V6M20 27.5V30.500" stroke="#b98a3c" strokeWidth="1.2" />
      <path d="M18.500 30.500V34.500M20 30.500V35M21.500 30.500V34.500" stroke="#c9474f" />
      <ellipse cx="20" cy="16.7" rx="12.500" ry="9.4" fill="#cf4a44" />
      <path d="M20 7.300C13 9.500 13 24 20 26.100C27 24 27 9.500 20 7.300ZM20 7.300V26.100M12.500 9.200C8.600 13 8.600 20.500 12.500 24.200M27.500 9.200C31.400 13 31.400 20.500 27.500 24.200" stroke="#9c2f33" />
      <path d="M10.600 13Q12 10.600 14.400 9.600" stroke="#f0a898" strokeWidth="1.5" />
      <rect x="15" y="5.600" width="10" height="2.800" rx=".8" fill="#d9ac58" />
      <rect x="15" y="25" width="10" height="2.800" rx=".8" fill="#d9ac58" />
    </>
  ),
  valentine: (
    <>
      <rect x="6.5" y="11" width="27" height="18.5" rx="2" fill="#efe4da" />
      <path d="M7 12L20 22.5L33 12" stroke="#c9b5a5" strokeWidth="1.2" />
      <path d="M7 29L16.4 20M33 29L23.6 20" stroke="#d8c7b9" />
      <path d="M20 26C14.5 22 15.4 17 20 19.4C24.6 17 25.5 22 20 26Z" fill="#c9474f" />
    </>
  ),
  spring: (
    <>
      {[0, 72, 144, 216, 288].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 20 18)`}>
          <path d="M20 18C12.25 14.25 13.75 5.5 18.5 5.5L20 7.25L21.5 5.5C26.25 5.5 27.75 14.25 20 18Z" fill="#eab0c4" />
          <path d="M20 17V12.2M18.9 17L17.9 13.2M21.1 17L22.1 13.2" stroke="#b9627f" strokeWidth=".8" />
        </g>
      ))}
      <circle cx="20" cy="18" r="1.7" fill="#c8607f" />
    </>
  ),
  holi: (
    <>
      <path d="M9 22Q13 9.500 20 7Q27 9.500 31 22Z" fill="#d6558a" />
      <path d="M20 7Q27 9.500 31 22H22Q25 13 20 7Z" fill="#b53f72" />
      <path d="M6.500 21.500H33.500Q32 32.500 20 32.500Q8 32.500 6.500 21.500Z" fill="#b9694a" />
      <path d="M33.500 21.500Q32 32.500 20 32.500Q17.500 32.500 15.500 32Q27 30.500 28.500 21.500Z" fill="#96503a" />
      <path d="M8.400 25.500Q20 29 31.600 25.500" stroke="#f1d9b8" strokeDasharray=".1 2.600" strokeWidth="1.500" />
      <g fill="#e2b13c">
        <circle cx="8" cy="12" r="1.500" />
        <circle cx="11.500" cy="6.500" r="1" />
      </g>
      <g fill="#35a39a">
        <circle cx="32" cy="11" r="1.600" />
        <circle cx="28.500" cy="5" r="1" />
      </g>
      <circle cx="35" cy="16.500" r="1" fill="#8c63c4" />
    </>
  ),
  easter: (
    <>
      <path d="M20 4.5C26 4.5 30 14 30 21S26 32.5 20 32.5S10 28 10 21S14 4.5 20 4.5Z" fill="#8fb6dd" />
      <path d="M30 21C30 28 26 32.5 20 32.5C16 32.5 13.2 30.8 11.6 28C22 29.5 27.5 21 26.6 11C28.7 14 30 18 30 21Z" fill="#6d97c2" />
      <path d="M10.8 16L14 12.8L17 16L20 12.8L23 16L26 12.8L29.2 16" stroke="#fff3e2" strokeWidth="1.7" />
      <path d="M10.2 23.5Q20 27 29.8 23.5" stroke="#f0c868" strokeWidth="2" />
      <g fill="#e88eaa">
        <circle cx="14.5" cy="20" r="1.3" />
        <circle cx="20" cy="20.8" r="1.3" />
        <circle cx="25.5" cy="20" r="1.3" />
      </g>
    </>
  ),
  night_sky: (
    <>
      <path d="M24.5 6A11.5 11.5 0 1 0 31.5 23.5A10 10 0 0 1 24.5 6Z" fill="#e4dcc2" />
      <circle cx="15.5" cy="20" r="2" fill="#cbc2a6" />
      <circle cx="19.5" cy="26" r="1.3" fill="#cbc2a6" />
      <g fill="#cfd8ee">
        <path d="M31 9l.9 2.3 2.3 .9-2.3 .9L31 15.4l-.9-2.3-2.3-.9 2.3-.9Z" />
        <circle cx="6.5" cy="8" r="1" />
        <circle cx="34" cy="19.5" r="0.9" />
      </g>
    </>
  ),
  onam: (
    <>
      <circle cx="20" cy="18" r="15" fill="#6f9a52" />
      <circle cx="20" cy="18" r="12.800" fill="#f3e3b4" />
      <g fill="#e2952f">
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} transform={`rotate(${i * 30} 20 18)`} cx="20" cy="8.200" rx="2.300" ry="3" />
        ))}
      </g>
      <circle cx="20" cy="18" r="7.800" fill="#c23f3a" />
      <g fill="#f0c24e">
        {Array.from({ length: 8 }, (_, i) => (
          <ellipse key={i} transform={`rotate(${i * 45} 20 18)`} cx="20" cy="13.400" rx="1.700" ry="3" />
        ))}
      </g>
      <circle cx="20" cy="18" r="2.400" fill="#8c3f8a" />
    </>
  ),
  autumn: (
    <>
      <path d="M9 31L15 25" stroke="#8a4a2c" strokeWidth="1.6" />
      <path
        d="M14 26C10.5 23 12 18.5 11 14C14 14.5 15 13.5 16.5 10C18.5 11.5 20 10.5 22 7.5C23.5 9.5 27 8.5 32 6C30 11 30 14 31.5 16C28.5 18 28 19.5 29 22C25.5 23 24.5 24.5 24.5 27.5C20.5 27 17.5 28.5 14 26Z"
        fill="#c4703a"
      />
      <path d="M14.5 25.5L28.5 10M19 20.5L17 14.5M19 20.5L26 22M23.5 15.5L23 11" stroke="#8a4a2c" />
    </>
  ),
  halloween: (
    <>
      <path d="M19 11C19.5 8 18.5 6.5 16.5 5.5L19 4C22 5.5 22 8.5 21.6 11Z" fill="#7c8e58" />
      <ellipse cx="13" cy="21.5" rx="7" ry="9.5" fill="#b8622e" />
      <ellipse cx="27" cy="21.5" rx="7" ry="9.5" fill="#b8622e" />
      <ellipse cx="20" cy="21.5" rx="8" ry="10.5" fill="#d27a3e" />
      <path d="M13 19.5L15.5 15L18 19.5ZM22 19.5L24.5 15L27 19.5ZM19 22.5L20 20.5L21 22.5Z" fill="#ffd58a" />
      <path d="M10.5 23Q20 28 29.5 23Q28 29.5 20 30Q12 29.5 10.5 23Z" fill="#ffd58a" />
      <path d="M16 25.7h2.4v2.3H16ZM22.5 28h2.4v2.3h-2.4Z" fill="#c26a33" />
    </>
  ),
};

export const FestivalPicture = ({ festival }: { festival: Festival }) => (
  <svg viewBox="0 0 40 36" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PICTURE[festival]}
  </svg>
);
