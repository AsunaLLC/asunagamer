"use client";

import { useEffect } from "react";
import { avoidKeyboard } from "@/lib/keyboard";

/** Keeps focused text fields, the host's and the games', above a phone's on-screen keyboard (lib/keyboard.ts). */
export function KeyboardAvoider() {
  useEffect(() => avoidKeyboard(), []);
  return null;
}
