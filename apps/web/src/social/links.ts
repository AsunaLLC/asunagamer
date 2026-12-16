import type { PuzzleResult } from "@purrhaps/core";

export type Player = { id: string; displayName: string; color: string };
export type Group = { id: string; name: string };
export type Score = Pick<PuzzleResult, "puzzleNumber" | "gameId" | "outcome" | "tries" | "maxTries">;
export type SocialLink =
  | { kind: "challenge"; player: Player; score: Score }
  | { kind: "invite"; player: Player; group: Group };

const VERSION = 1;
const MAX_HASH_LENGTH = 512;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isName(value: unknown, limit: number): boolean {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= limit &&
    value.trim() === value &&
    !/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(value)
  );
}

export function isPlayer(value: unknown): value is Player {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    UUID.test(value.id) &&
    isName(value.displayName, 24) &&
    typeof value.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(value.color)
  );
}

export function isGroup(value: unknown): value is Group {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    UUID.test(value.id) &&
    isName(value.name, 32)
  );
}

export function isScore(value: unknown): value is Score {
  if (!isRecord(value)) return false;
  const { puzzleNumber, gameId, outcome, tries, maxTries } = value;
  return (
    typeof puzzleNumber === "number" &&
    Number.isSafeInteger(puzzleNumber) &&
    puzzleNumber > 0 &&
    typeof gameId === "string" &&
    gameId.length <= 64 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gameId) &&
    (outcome === "won" || outcome === "lost") &&
    typeof tries === "number" &&
    Number.isInteger(tries) &&
    typeof maxTries === "number" &&
    Number.isInteger(maxTries) &&
    tries >= 1 &&
    tries <= maxTries &&
    maxTries <= 100
  );
}

export function containsLink(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "");
  const scheme = /(?:\/\/\S|\b(?:https?|ftp|mailto|tel|javascript|data|file):\S|\bwww\.)/iu;
  const domain = /[\p{L}\p{N}][.。](?:\p{L}{2,}|xn--[\w-]+)(?![\p{L}\p{N}])/iu;
  return scheme.test(normalized) || domain.test(normalized) || /\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(normalized);
}

// Host profiles and results may carry private fields. Only copy public primitives.
function publicLink(kind: unknown, data: unknown): SocialLink | null {
  if (!isRecord(data) || !isPlayer(data.player)) return null;
  const { id, displayName, color } = data.player;
  if (containsLink(displayName)) return null;
  const player = { id, displayName, color };
  if (kind === "challenge" && isScore(data.score)) {
    const { puzzleNumber, gameId, outcome, tries, maxTries } = data.score;
    return { kind, player, score: { puzzleNumber, gameId, outcome, tries, maxTries } };
  }
  if (kind === "invite" && isGroup(data.group) && !containsLink(data.group.name)) {
    return { kind, player, group: { id: data.group.id, name: data.group.name } };
  }
  return null;
}

export function encodeLink(link: SocialLink): string {
  const clean = publicLink(link.kind, link);
  if (!clean) throw new TypeError("Invalid social link");
  const { kind, ...data } = clean;
  const bytes = new TextEncoder().encode(JSON.stringify({ v: VERSION, ...data }));
  const base64 = btoa(String.fromCharCode(...bytes));
  return `#${kind}=${base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export function decodeLink(hash: string): SocialLink | null {
  if (typeof hash !== "string" || hash.length > MAX_HASH_LENGTH) return null;
  const match = /^#(challenge|invite)=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!match) return null;
  try {
    const binary = atob(match[2]!.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!isRecord(data) || data.v !== VERSION) return null;
    const link = publicLink(match[1], data);
    // Require canonical v1 bytes, rejecting extra or duplicate keys and ambiguous encodings.
    return link && encodeLink(link) === hash ? link : null;
  } catch {
    return null;
  }
}
