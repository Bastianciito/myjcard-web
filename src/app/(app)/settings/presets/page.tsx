import type { Metadata } from "next";

import { messages } from "@/messages/es";

import { PresetSettings } from "./preset-settings";

export const metadata: Metadata = { title: messages.presets.title };

export default function PresetsPage() {
  return <PresetSettings />;
}
