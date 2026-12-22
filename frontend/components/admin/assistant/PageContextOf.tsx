"use client";

import { usePageContext, type PageContext } from "../../../hooks/usePageContext";

/** [`usePageContext`] for a page that only knows what it shows once its data is there. It draws nothing. */
export default function PageContextOf(props: PageContext) {
  usePageContext(props);
  return null;
}
