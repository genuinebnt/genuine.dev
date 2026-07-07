import AdminSettingsShell from "../../../../components/admin/AdminSettingsShell";
import AnalyticsDashboard from "../../../../components/admin/AnalyticsDashboard";

export default function AnalyticsSettingsPage() {
  return (
    <AdminSettingsShell active="analytics">
      <AnalyticsDashboard />
    </AdminSettingsShell>
  );
}
