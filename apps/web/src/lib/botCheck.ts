/**
 * The bot check before Purrhaps emails a sign-in code: Cloudflare Turnstile,
 * which Supabase Auth verifies (README, "Bot check and sign-in limits"). It
 * runs in the background and shows a box to tick only when Cloudflare isn't
 * sure. Nothing loads from Cloudflare until a guest opens sign-in.
 */

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/**
 * How long to wait for a background check before asking Supabase anyway. It
 * takes 3 to 7 seconds on a fast computer, so leave room for slow phones.
 */
export const WAIT_MS = 20_000;

export interface TurnstileOptions {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  size: "flexible" | "compact";
  theme: "light";
  "response-field": boolean;
  callback(token: string): void;
  "expired-callback"(): void;
  "error-callback"(code: string): boolean;
  "before-interactive-callback"(): void;
  "after-interactive-callback"(): void;
}

export interface Turnstile {
  render(host: HTMLElement, options: TurnstileOptions): string | null | undefined;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let script: Promise<Turnstile> | null = null;

export function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const el = document.createElement("script");
    const fail = () => {
      // Blocked or offline: the next try downloads it again.
      script = null;
      el.remove();
      reject(new Error("The bot check didn't load."));
    };
    el.src = SCRIPT_URL;
    el.async = true;
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    el.onerror = fail;
    document.head.append(el);
  });
  return script;
}

export interface BotCheck {
  /** Begin checking in the background, so a token is ready when it is needed. */
  start(): void;
  /**
   * A fresh single-use token. Waits while the player has a box to tick.
   * Undefined when the check can't run: Supabase then decides, so sign-in
   * keeps working whenever its bot check is off.
   */
  token(): Promise<string | undefined>;
  /** Stop. A token() still waiting never settles: the player closed sign-in, so nothing is sent. */
  remove(): void;
}

export function createBotCheck(options: {
  host: HTMLElement;
  siteKey: string;
  size: TurnstileOptions["size"];
  onInteractive(needed: boolean): void;
  /** Cloudflare's error code, or "load" when its script was blocked. */
  onError(code: string): void;
  load?: () => Promise<Turnstile>;
}): BotCheck {
  const { host, siteKey, size, onInteractive, onError, load = loadTurnstile } = options;
  let api: Turnstile | null = null;
  let id: string | null = null;
  let state: "idle" | "running" | "spent" | "removed" = "idle";
  let ready: string | undefined;
  let interactive = false;
  let waiting: ((token: string | undefined) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function settle(token: string | undefined) {
    clearTimeout(timer);
    const resolve = waiting;
    waiting = null;
    if (!resolve) {
      ready = token;
      return;
    }
    if (token !== undefined) state = "spent";
    resolve(token);
  }

  function setInteractive(needed: boolean) {
    interactive = needed;
    onInteractive(needed);
  }

  /** The player can take as long as they like over the box; the background check can't. */
  function giveUpLater() {
    clearTimeout(timer);
    timer = setTimeout(() => (interactive ? giveUpLater() : settle(undefined)), WAIT_MS);
  }

  function render(turnstile: Turnstile) {
    if (state === "removed") return;
    api = turnstile;
    id =
      turnstile.render(host, {
        sitekey: siteKey,
        action: "sign-in",
        appearance: "interaction-only",
        size,
        theme: "light",
        "response-field": false,
        callback: (token) => {
          setInteractive(false);
          settle(token);
        },
        // Turnstile fetches the next token itself.
        "expired-callback": () => {
          ready = undefined;
        },
        // Handled: Turnstile retries, and token() stops waiting on its own.
        "error-callback": (code) => {
          onError(code);
          setInteractive(false);
          return true;
        },
        "before-interactive-callback": () => setInteractive(true),
        "after-interactive-callback": () => setInteractive(false),
      }) ?? null;
  }

  function start() {
    if (state !== "idle") return;
    state = "running";
    load()
      .then(render)
      .catch(() => {
        if (state === "removed") return;
        state = "idle";
        onError("load");
        settle(undefined);
      });
  }

  return {
    start,
    token() {
      if (state === "removed") return Promise.resolve(undefined);
      if (ready !== undefined) {
        const token = ready;
        ready = undefined;
        state = "spent";
        return Promise.resolve(token);
      }
      const result = new Promise<string | undefined>((resolve) => {
        waiting?.(undefined);
        waiting = resolve;
      });
      giveUpLater();
      if (state === "spent" && api && id) {
        state = "running";
        api.reset(id);
      } else {
        start();
      }
      return result;
    },
    remove() {
      state = "removed";
      clearTimeout(timer);
      if (api && id) api.remove(id);
    },
  };
}
