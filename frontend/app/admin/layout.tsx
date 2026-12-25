"use client";

import "../../styles/owner.scss";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AdminSessionGuard } from "../../components/admin/session/AdminSessionGuard";
import { StatusFrame } from "../../components/status/StatusFrame";
import { CaptureDialog } from "../../components/admin/CaptureDialog";
import ConnectionBar from "../../components/ui/ConnectionBar";
import PageTransition from "../../components/motion/PageTransition";
import { hasSession } from "../../lib/auth";

const PUBLIC_ADMIN_PATHS = ["/admin/login"];
/** The editor keeps its own session guard, which also knows the draft it is protecting. */
const EDITOR_PATHS = ["/admin/new", "/admin/edit"];

type Gate = "checking" | "open" | "signed-out";

/**
 * Gates every /admin route behind a sign-in check before rendering children,
 * so an unauthenticated visitor never sees a flash of admin content.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_ADMIN_PATHS.includes(pathname);
  const hasOwnSessionGuard = EDITOR_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const [gate, setGate] = useState<Gate>(isPublic ? "open" : "checking");

  useEffect(() => {
    if (isPublic) return;
    setGate(hasSession() ? "open" : "signed-out");
  }, [isPublic, pathname]);

  if (isPublic || gate === "open") {
    return (
      <>
        <ConnectionBar writing={hasOwnSessionGuard} />
        {!isPublic && !hasOwnSessionGuard && <AdminSessionGuard />}
        {!isPublic && <CaptureDialog />}
        {hasOwnSessionGuard ? children : <PageTransition id={pathname}>{children}</PageTransition>}
      </>
    );
  }
  if (gate === "checking") return null;
  return (
    <StatusFrame
      fault="closed"
      tone="var(--warn)"
      eyebrow="Admin only"
      title="This part of the site is for the owner."
      lede="You're signed out, or your session ended on this device."
      code="401"
      codeCaption="sign in"
      reference={`GET ${pathname} · 401`}
      actions={
        <>
          <Link href="/admin/login" className="k-btn go">Sign in</Link>
          <Link href="/" className="k-btn">Back to reading</Link>
        </>
      }
    />
  );
}
