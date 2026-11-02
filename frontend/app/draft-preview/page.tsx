import type { Metadata } from "next";
import { DraftPreviewFrame } from "../../components/editor/DraftPreviewFrame";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** The editor's preview frame: the post page, rendered from a draft posted by the editor. */
export default function DraftPreviewPage() {
  return <DraftPreviewFrame />;
}
