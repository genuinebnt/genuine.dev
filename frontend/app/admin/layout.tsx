"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AssistantProvider } from "../../components/admin/assistant/AssistantProvider";
import FloatingAssistant from "../../components/admin/assistant/FloatingAssistant";
import { StatusFrame } from "../../components/status/StatusFrame";
import ConnectionBar from "../../components/ui/ConnectionBar";
import { getToken } from "../../lib/auth";

const PUBLIC_ADMIN_PATHS = ["/admin/login"];

type Gate = "checking" | "open" | "signed-out";

/**
 * Gates every /admin route behind a token check before rendering children,
 * so an unauthenticated visitor never sees a flash of admin content.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_ADMIN_PATHS.includes(pathname);
  const [gate, setGate] = useState<Gate>(isPublic ? "open" : "checking");

  useEffect(() => {
    if (isPublic) return;
    setGate(getToken() ? "open" : "signed-out");
  }, [isPublic, pathname]);

  if (isPublic || gate === "open") {
    return (
      <AssistantProvider>
        <ConnectionBar />
        {children}
        {!isPublic && <FloatingAssistant />}
      </AssistantProvider>
    );
  }
  if (gate === "checking") return null;
  return (
    <StatusFrame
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
