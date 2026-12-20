import { createRoot } from "react-dom/client";
import CountUp from "../components/ui/CountUp";

/** Mounts the real script-driven motion (the count-up) into the specimen page, so the test times shipped code. */
const host = document.getElementById("countup");
if (host) createRoot(host).render(<CountUp value={1200} />);
