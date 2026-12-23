import OnceSlow from "@/components/motion/OnceSlow";
import { TableSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <OnceSlow>
      <TableSkeleton />
    </OnceSlow>
  );
}
