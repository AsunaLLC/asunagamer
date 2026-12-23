"use client";

import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { type BotCheck, createBotCheck } from "@/lib/botCheck";
import { TURNSTILE_SITE_KEY } from "@/lib/config";
import { trackError } from "@/lib/events";

/** Turnstile's flexible box needs this much width; narrower dialogs get the compact one. */
const FLEXIBLE_MIN_WIDTH = 300;

export type BotCheckHandle = Pick<BotCheck, "token">;

/**
 * Where the sign-in bot check runs. It takes no room and shows nothing unless
 * Cloudflare needs the player to tick a box. `start` begins the check early,
 * since it takes several seconds; otherwise it begins when a token is asked for.
 */
export function BotCheckBox({ start, ref }: { start: boolean; ref: Ref<BotCheckHandle> }) {
  const host = useRef<HTMLDivElement>(null);
  const check = useRef<BotCheck | null>(null);
  const [interactive, setInteractive] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el || !TURNSTILE_SITE_KEY) return;
    const width = el.closest(".account")?.clientWidth ?? FLEXIBLE_MIN_WIDTH;
    const created = createBotCheck({
      host: el,
      siteKey: TURNSTILE_SITE_KEY,
      size: width < FLEXIBLE_MIN_WIDTH ? "compact" : "flexible",
      onInteractive: setInteractive,
      onError: (code) => trackError("sign_in", `bot check: ${code}`),
    });
    check.current = created;
    return () => {
      check.current = null;
      created.remove();
    };
  }, []);

  useEffect(() => {
    if (start) check.current?.start();
  }, [start]);

  useImperativeHandle(
    ref,
    () => ({
      token: () => check.current?.token() ?? Promise.resolve(undefined),
    }),
    [],
  );

  useEffect(() => {
    if (interactive) host.current?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [interactive]);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <div className="account-check" data-interactive={interactive || undefined}>
      <p className="muted" aria-live="polite">
        {interactive && "Tick the box to get your code."}
      </p>
      <div ref={host} />
    </div>
  );
}
