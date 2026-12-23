import { headers } from "next/headers";
import type { ReactNode } from "react";
import PageTook from "../../components/speed/PageTook";
import { ARRIVED_HEADER } from "./arrived";
import { databaseWait } from "./answers";

/**
 * Wraps a page made on the server so that it says how long that took. The browser can't tell by itself: a page that streams
 * answers before it is ready. `lib/speed/timed.test.ts` keeps every such page wrapped.
 */
export function timed<Props>(page: (props: Props) => Promise<ReactNode>) {
  return async function TimedPage(props: Props) {
    const began = Date.now();
    const arrived = Number((await headers()).get(ARRIVED_HEADER)) || began;
    const content = await page(props);
    const server = Date.now() - arrived;
    return (
      <>
        {content}
        <PageTook at={Date.now()} server={server} database={Math.min(server, Math.round(databaseWait()))} />
      </>
    );
  };
}
