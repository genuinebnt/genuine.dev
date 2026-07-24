"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken } from "../../lib/auth";

const PUBLIC_ADMIN_PATHS = ["/admin/login"];

/**
 * Gates every /admin route behind a token check *before* rendering children,
 * so an unauthenticated visitor never sees a flash of admin content while
 * each page's own effect-based redirect is still in flight — individual
 * pages' checks become redundant but harmless once this runs first.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_ADMIN_PATHS.includes(pathname);
  const [checked, setChecked] = useState(isPublic);

  useEffect(() => {
    if (isPublic) return;
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    setChecked(true);
  }, [isPublic, pathname, router]);

  if (!checked) return null;
  return <>{children}</>;
}
