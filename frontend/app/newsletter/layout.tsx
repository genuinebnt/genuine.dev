import type { ReactNode } from "react";
import { HeaderPlace } from "../../components/header/HeaderPlace";

/** The pages a newsletter mail leads to: none is in an area, so they share one name in the header's crumb. */
export default function NewsletterLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <HeaderPlace here="Newsletter" />
      {children}
    </>
  );
}
