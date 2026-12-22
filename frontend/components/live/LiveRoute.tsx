"use client";

import { usePathname, useRouter } from "next/navigation";
import { useSiteChanges } from "../../hooks/useSiteChanges";
import { TOPICS } from "../../lib/live/changes";

/**
 * A public page the owner has open is rendered again on the server when the assistant changes something, which keeps the
 * scroll position and what the page's own components hold. Admin screens read their own data instead.
 */
export default function LiveRoute() {
  const router = useRouter();
  const pathname = usePathname();
  useSiteChanges(TOPICS, () => !pathname.startsWith("/admin") && router.refresh());
  return null;
}
