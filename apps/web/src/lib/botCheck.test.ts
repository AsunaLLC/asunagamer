import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBotCheck, type Turnstile, type TurnstileOptions, WAIT_MS } from "./botCheck";

function setup(load?: () => Promise<Turnstile>) {
  let options: TurnstileOptions | undefined;
  const api = {
    render: vi.fn((_host: HTMLElement, o: TurnstileOptions) => {
      options = o;
      return "w1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  const check = createBotCheck({
    host: {} as HTMLElement,
    siteKey: "key",
    size: "flexible",
    onInteractive: () => {},
    onError: () => {},
    load: load ?? (() => Promise.resolve(api)),
  });
  return { api, check, widget: () => options! };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("createBotCheck", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("hands over a token that was ready early, then fetches a new one: each works once", async () => {
    const { api, check, widget } = setup();
    check.start();
    await flush();
    widget().callback("one");
    expect(await check.token()).toBe("one");

    const second = check.token();
    expect(api.reset).toHaveBeenCalledWith("w1");
    widget().callback("two");
    expect(await second).toBe("two");
    expect(api.render).toHaveBeenCalledTimes(1);
  });

  it("doesn't hand over an expired token", async () => {
    const { check, widget } = setup();
    check.start();
    await flush();
    widget().callback("old");
    widget()["expired-callback"]();
    const token = check.token();
    widget().callback("new");
    expect(await token).toBe("new");
  });

  it("goes on without a token when the check is blocked, and tries again next time", async () => {
    const load = vi.fn(() => Promise.reject<Turnstile>(new Error("blocked")));
    const { check } = setup(load);
    expect(await check.token()).toBeUndefined();
    expect(await check.token()).toBeUndefined();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("stops waiting for a silent check, but never while the player has a box to tick", async () => {
    const { check, widget } = setup();
    const settled = vi.fn();
    void check.token().then(settled);
    await flush();
    widget()["before-interactive-callback"]();
    await vi.advanceTimersByTimeAsync(WAIT_MS * 3);
    expect(settled).not.toHaveBeenCalled();
    widget()["after-interactive-callback"]();
    await vi.advanceTimersByTimeAsync(WAIT_MS);
    expect(settled).toHaveBeenCalledWith(undefined);
  });

  it("sends nothing after sign-in is closed", async () => {
    const { api, check } = setup();
    const settled = vi.fn();
    void check.token().then(settled);
    await flush();
    check.remove();
    await vi.advanceTimersByTimeAsync(WAIT_MS * 2);
    expect(settled).not.toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith("w1");
  });
});
