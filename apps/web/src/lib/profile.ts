import { isPuzzleResult, type PuzzleResult, puzzleIdOf } from "@purrhaps/core";
import { parseCompleteResult } from "@purrhaps/sdk/host";
import { PALETTE } from "@purrhaps/theme";
import { isName, isPlayer, type Player } from "../social/links";
import { type AvatarId, defaultAvatar } from "./avatars";
import { getStorage } from "./storage";

export type Profile = Player & { avatar: AvatarId };

export const PROFILE_KEY = "dg:v2:profile";
export const colors: Record<string, string> = {
  Pink: PALETTE.pink,
  Purple: PALETTE.purple,
  Lilac: PALETTE.lilac,
  Tangerine: PALETTE.tangerine,
  Ink: PALETTE.ink,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validName(name: string): boolean {
  return isName(name, 24);
}

function parseProfile(value: unknown): Profile | null {
  if (!isPlayer(value)) return null;
  const { id, displayName, color } = value;
  return { id, displayName, color, avatar: value.avatar ?? defaultAvatar(id) };
}

export function saveProfile(profile: Profile) {
  getStorage().setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function getProfile(): Profile {
  const raw = getStorage().getItem(PROFILE_KEY);
  if (raw !== null) {
    try {
      const saved = parseProfile(JSON.parse(raw));
      if (saved) return saved;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    console.warn("Unreadable Purrhaps profile. Creating a new one without changing results.");
  }
  // getRandomValues also works on phones previewing the site over local HTTP.
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
  const palette = Object.values(colors);
  const profile = {
    id,
    avatar: defaultAvatar(id),
    displayName: `Guest ${hex.slice(0, 4).toUpperCase()}`,
    color: palette[parseInt(hex.slice(4, 6), 16) % palette.length]!,
  };
  saveProfile(profile);
  return profile;
}

export interface Backup {
  format: "purrhaps-v3";
  profile: Profile;
  results: PuzzleResult[];
}

export function parseBackup(text: string): Backup {
  const invalid = new Error("Choose a valid Purrhaps backup.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw invalid;
  }
  if (!isRecord(data) || (data.format !== "daily-guesser-v2" && data.format !== "purrhaps-v3") || !Array.isArray(data.results)) throw invalid;
  const profile = parseProfile(data.profile);
  if (!profile) throw invalid;
  const seen = new Set<string>();
  const results: PuzzleResult[] = [];
  for (const value of data.results) {
    if (!isRecord(value) || !isPuzzleResult(value) || seen.has(puzzleIdOf(value))) throw invalid;
    const { puzzleNumber, slot, gameId, puzzleId, gameTitle, maxTries, completedAt } = value;
    const score = parseCompleteResult(value, maxTries);
    if (!score) throw invalid;
    seen.add(puzzleIdOf(value));
    results.push({
      puzzleNumber,
      ...(slot !== undefined ? { slot } : {}),
      gameId,
      ...(puzzleId !== undefined ? { puzzleId } : {}),
      gameTitle,
      maxTries,
      completedAt,
      ...score,
    });
  }
  return { format: "purrhaps-v3", profile, results };
}
