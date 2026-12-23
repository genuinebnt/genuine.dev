import OnceSlow from "@/components/motion/OnceSlow";
import { ArticleSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <OnceSlow>
      <ArticleSkeleton />
    </OnceSlow>
  );
}
