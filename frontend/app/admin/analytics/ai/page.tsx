import { Suspense } from "react";
import AiUsage from "../../../../components/admin/analytics/ai/AiUsage";

export default function AiUsagePage() {
  // The view, its filters and the open part of the log are in the address, which needs a boundary.
  return (
    <Suspense>
      <AiUsage />
    </Suspense>
  );
}
