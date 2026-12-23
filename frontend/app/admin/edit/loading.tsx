import OnceSlow from "@/components/motion/OnceSlow";
import { EditorSkeleton } from "@/components/editor/EditorSkeleton";

export default function Loading() {
  return (
    <OnceSlow>
      <EditorSkeleton waitingFor="document" />
    </OnceSlow>
  );
}
