import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import AnalyticsDashboard, { type Tab } from "../../../../components/admin/AnalyticsDashboard";

function toTab(value: string | undefined): Tab {
  return value === "content" || value === "logs" ? value : "overview";
}

/** `?tab=content|logs` deep-links a dashboard tab so a view can be linked or bookmarked. */
export default async function AnalyticsSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return (
    <AdminSettingsShell active="analytics">
      <AnalyticsDashboard initialTab={toTab(tab)} />
    </AdminSettingsShell>
  );
}
