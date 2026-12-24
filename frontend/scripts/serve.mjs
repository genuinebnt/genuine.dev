/**
 * Starts the built site. First it leaves a copy of this version's scripts and stylesheets in `KEPT_BUILD_FILES_DIR`, a folder every version
 * shares and the gateway answers from (`gateway/Caddyfile`): a page that was open before a deploy still finds the files it was made with, and
 * during a deploy, when two versions answer side by side, it does not matter which of them a file is asked of.
 */
import { keepBuildFiles } from "./keptBuildFiles.mjs";

const kept = process.env.KEPT_BUILD_FILES_DIR;
if (kept) {
  try {
    const { added, removed } = await keepBuildFiles(new URL("../.next/static/", import.meta.url).pathname, kept);
    console.log(`Build files: ${added} new in ${kept}, ${removed} old ones removed`);
  } catch (error) {
    // The gateway asks this server for what it does not find in the folder, so the site works without the copy.
    console.error("The build files could not be kept for pages that are already open:", error);
  }
}

await import("../server.js");
