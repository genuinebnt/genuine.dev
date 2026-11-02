"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { readParam, withParam } from "./urlState";

/**
 * A string-valued piece of page state kept in the URL (`?sort=old`). Changing it replaces the
 * history entry rather than adding one, so Back leaves the page instead of stepping through filters.
 */
export function useUrlState<T extends string>(
  key: string,
  parse: (raw: string) => T | undefined,
  fallback: T,
): [value: T, set: (next: T) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const value = readParam(search, key, parse, fallback);
  const set = useCallback(
    (next: T) => {
      const query = withParam(new URLSearchParams(search.toString()), key, next, fallback).toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, search, key, fallback],
  );
  return [value, set];
}
