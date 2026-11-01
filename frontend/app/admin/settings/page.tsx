import { redirect } from "next/navigation";

/** Settings opens on its first section, as the board's rail does. */
export default function SettingsIndexPage() {
  redirect("/admin/settings/site");
}
