import type { Metadata } from "next";
import { HeaderPlace } from "../../components/header/HeaderPlace";
import { StatusCentre, StatusIcon } from "../../components/status/StatusCentre";
import { SiteStatus } from "../../components/status/SiteStatus";
import { fetchStatusHistory } from "../../lib/siteStatus";
import { timed } from "../../lib/speed/timed";

export const metadata: Metadata = { title: "Status" };
export const dynamic = "force-dynamic";

export default timed(async function Status() {
  const snapshot = await fetchStatusHistory();
  return (
    <>
      <HeaderPlace here="Status" />
      {snapshot ? (
        <SiteStatus history={snapshot.history} now={snapshot.readAt} />
      ) : (
        <StatusCentre fault="unavailable" tone="var(--bad)" icon={<StatusIcon glyph="clock" />} title="Can't reach the server">
          <p>The status page could not load its figures, which usually means the API is down. Try again in a minute.</p>
        </StatusCentre>
      )}
    </>
  );
});
