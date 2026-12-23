import OnceSlow from "@/components/motion/OnceSlow";
import { ListSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <OnceSlow>
      <ListSkeleton />
    </OnceSlow>
  );
}
