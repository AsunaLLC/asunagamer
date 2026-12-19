"use client";

import { useEffect } from "react";
import { installAudio } from "@/lib/audio";

/** Arms the audio engine once per page: nothing plays before the player's first tap. */
export function AudioRoot() {
  useEffect(() => installAudio(), []);
  return null;
}
