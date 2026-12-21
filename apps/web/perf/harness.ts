/** Shared by the perf scripts: command-line options, the throttled phone and a local Pages-like server. */
import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { type Browser, type BrowserContext, chromium, type Page } from "@playwright/test";

const args = process.argv.slice(2);
export const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
export const flag = (name: string) => args.includes(name);

/** Lighthouse's mobile profile: 150 ms RTT, 1.6 Mbps down, 750 Kbps up, 4x CPU slowdown. */
export const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
export const CPU_SLOWDOWN = 4;

export async function throttle(context: BrowserContext, page: Page): Promise<void> {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", NETWORK);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
}

/** Chromium with the sandboxed game frame kept in the page's process, so the page's throttling applies to it too. */
export function launch(): Promise<Browser> {
  return chromium.launch({ args: ["--disable-features=IsolateSandboxedIframes", "--disable-site-isolation-trials"] });
}

/** A port nothing else is listening on (other checkouts may run servers too). */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

/** Serve a static export like a static host does (gzip, `max-age=600`). */
export async function startLocalServer(dir: string): Promise<{ base: string; server: ChildProcess }> {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const port = await freePort();
  const server = spawn("node", ["scripts/serve-static.mjs", dir, "--port", String(port), "--cache", "max-age=600"], {
    cwd: root,
    stdio: "ignore",
  });
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) break;
    try {
      if ((await fetch(`${base}/`)).ok) return { base, server };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  server.kill();
  throw new Error("local server did not start; run `pnpm build` first");
}
