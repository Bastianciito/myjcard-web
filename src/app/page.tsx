import { redirect } from "next/navigation";

import { DECKS_PATH } from "@/lib/paths";

export default function HomePage() {
  redirect(DECKS_PATH);
}
