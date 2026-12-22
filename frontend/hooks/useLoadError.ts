"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { loadFailureReason } from "../lib/admin/loadFailure";

/**
 * Why an admin screen's own content could not be read. `failed` keeps the reason for `LoadError` to show, or goes to
 * sign-in when the session ended; `loaded` clears it.
 */
export function useLoadError() {
  const router = useRouter();
  const [reason, setReason] = useState<string | null>(null);
  const failed = useCallback(
    (failure: unknown) => {
      const why = loadFailureReason(failure);
      if (why === null) router.push("/admin/login");
      else setReason(why);
    },
    [router],
  );
  const loaded = useCallback(() => setReason(null), []);
  return { reason, failed, loaded };
}
