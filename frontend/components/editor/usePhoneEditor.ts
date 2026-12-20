"use client";

import { useEffect, useState } from "react";
import { EDITOR_PHONE_QUERY } from "../../lib/editor/layout";

/** Whether the editor is in its phone layout, where the side panel is a sheet and a selection is asked about from a chip. */
export function usePhoneEditor(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(EDITOR_PHONE_QUERY);
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return phone;
}
