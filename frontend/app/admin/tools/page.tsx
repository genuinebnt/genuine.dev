import { Suspense } from "react";
import AuthorTools from "../../../components/admin/tools/AuthorTools";

export default function AuthorToolsPage() {
  // The page reads `?doc=` (a review-comment notification links there), which needs a boundary.
  return (
    <Suspense>
      <AuthorTools />
    </Suspense>
  );
}
