import type { Metadata } from "next";
import { GuestbookPage } from "../../components/guestbook/GuestbookPage";
import { fetchGuestbook } from "../../lib/guestbook";

export const metadata: Metadata = { title: "Guestbook" };
export const dynamic = "force-dynamic";

export default async function Guestbook() {
  return <GuestbookPage notes={await fetchGuestbook()} />;
}
