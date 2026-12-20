import type { ReactNode } from "react";
import { SettingsDraftProvider } from "../../../components/admin/settings/draft";

/** Keeps the unsaved-change count above the pages, so the save bar and the leave guard see every panel's edits. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsDraftProvider>{children}</SettingsDraftProvider>;
}
