import { redirect } from "next/navigation";

/** The old slate is now part of the calendar. Kept so bookmarks still work. */
export default function SlatePage() {
  redirect("/calendar");
}
