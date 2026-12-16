import { type SpeedrunRun, speedrunReport } from "@purrhaps/core";
import { BASE_PATH } from "@/lib/config";

/**
 * `pnpm speedrun` serves the site with two extra routes that save the run to
 * the repo (`.speedrun/feedback.json` and a Markdown report). Anywhere else,
 * GitHub Pages included, they don't exist: the run stays on the device and
 * "Copy report" is the way out.
 */
const ENDPOINT = `${BASE_PATH.replace(/\/$/, "")}/__speedrun`;

export interface SpeedrunServer {
  /** Where the server writes the run, as an absolute path on the computer running it. */
  file: string;
  markdown: string;
}

export async function findSpeedrunServer(): Promise<SpeedrunServer | null> {
  try {
    const res = await fetch(`${ENDPOINT}/status`, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: unknown; file?: unknown; markdown?: unknown };
    return json.ok === true && typeof json.file === "string" && typeof json.markdown === "string"
      ? { file: json.file, markdown: json.markdown }
      : null;
  } catch {
    return null;
  }
}

/** Save the whole run on the server: `response` after each game's feedback, `report` at the end. True when saved. */
export async function sendRun(kind: "response" | "report", run: SpeedrunRun, gameId?: string): Promise<boolean> {
  try {
    const res = await fetch(`${ENDPOINT}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, run, ...(gameId ? { gameId } : {}) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Copy the run's Markdown report. Works on plain-HTTP LAN addresses too, where `navigator.clipboard` is missing. */
export async function copyReport(run: SpeedrunRun): Promise<boolean> {
  const text = speedrunReport(run);
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Blocked: try the old way.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
