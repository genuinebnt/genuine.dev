import { MENU_ICONS } from "./menuIcons";

/** The cross that closes or takes something away. Without a `size` it is as large as the control draws its icons. */
export default function CloseIcon({ size }: { size?: number }) {
  return (
    <svg className="k-ico" viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d={MENU_ICONS.close} />
    </svg>
  );
}
