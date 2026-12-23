import OnceSlow from "@/components/motion/OnceSlow";
import { PostSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <OnceSlow>
      <PostSkeleton />
    </OnceSlow>
  );
}
