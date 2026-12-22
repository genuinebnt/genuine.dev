import { Suspense } from "react";
import SiteHealthBoard from "../../../components/admin/health/SiteHealthBoard";

export default function SiteHealthPage() {
  // The board reads `?open=` (the Library links to the row it counts), which needs a boundary.
  return (
    <Suspense>
      <SiteHealthBoard />
    </Suspense>
  );
}
