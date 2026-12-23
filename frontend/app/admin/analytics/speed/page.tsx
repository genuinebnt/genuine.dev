import { Suspense } from "react";
import SpeedPage from "../../../../components/admin/analytics/speed/SpeedPage";

export default function AnalyticsSpeedPage() {
  // The view and its filters are in the address, which needs a boundary.
  return (
    <Suspense>
      <SpeedPage />
    </Suspense>
  );
}
