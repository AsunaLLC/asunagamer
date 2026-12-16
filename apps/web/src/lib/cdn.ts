import { type DailyManifest, gameEntryPath, type GameRef, manifestPath, parseManifest } from "@purrhaps/core";
import { CDN_BASE_URL } from "./config";

export class PuzzleNotFoundError extends Error {
  override name = "PuzzleNotFoundError";
}

export async function fetchManifest(puzzleNumber: number): Promise<DailyManifest> {
  const res = await fetch(`${CDN_BASE_URL}/${manifestPath(puzzleNumber)}`, { cache: "no-cache" });
  if (res.status === 404) throw new PuzzleNotFoundError(`Puzzle #${puzzleNumber}'s game isn't ready yet.`);
  if (!res.ok) throw new Error(`Could not load puzzle #${puzzleNumber} (HTTP ${res.status}).`);
  const manifest = parseManifest(await res.json());
  if (manifest.puzzleNumber !== puzzleNumber) throw new Error("Puzzle manifest does not match its number.");
  return manifest;
}

export function gameUrl(game: GameRef): string {
  return `${CDN_BASE_URL}/${gameEntryPath(game)}`;
}
