import { Suspense } from "react";
import PublishingCalendar from "../../../components/admin/library/PublishingCalendar";

export default function Calendar() {
  // The calendar reads `?at=` and `?view=`, which only the browser knows.
  return (
    <Suspense fallback={<div className="c-page" aria-busy="true" />}>
      <PublishingCalendar />
    </Suspense>
  );
}
