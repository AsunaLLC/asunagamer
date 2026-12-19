import { isName, isPlayer, type Player } from "../social/links";
import { type AvatarId, defaultAvatar } from "./avatars";
import { playerName } from "./format";
import { guestName } from "./guestName";
import { getStorage } from "./storage";

export type Profile = Pick<Player, "id" | "displayName"> & { avatar: AvatarId };

export const PROFILE_KEY = "dg:v2:profile";

export function validName(name: string): boolean {
  return isName(name, 24);
}

function parseProfile(value: unknown): Profile | null {
  if (!isPlayer(value)) return null;
  const { id } = value;
  return { id, displayName: playerName(value), avatar: value.avatar ?? defaultAvatar(id) };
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
  const profile = {
    id,
    avatar: defaultAvatar(id),
    displayName: guestName(id),
  };
  saveProfile(profile);
  return profile;
}
