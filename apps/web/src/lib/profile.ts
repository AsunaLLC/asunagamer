import { type AvatarId, defaultAvatar, isAvatar } from "./avatars";
import { withoutEmoji } from "./format";
import { guestName } from "./guestName";
import { getStorage } from "./storage";

export type Profile = { id: string; displayName: string; avatar: AvatarId };

export const PROFILE_KEY = "dg:v2:profile";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validName(name: unknown): name is string {
  return typeof name === "string" && name.length > 0 && name.length <= 24 &&
    name.trim() === name && !/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(name);
}

function parseProfile(value: unknown): Profile | null {
  if (!value || typeof value !== "object" || !("id" in value) || !("displayName" in value)) return null;
  const { id, displayName } = value;
  const color = "color" in value ? value.color : undefined;
  const avatar = "avatar" in value ? value.avatar : undefined;
  if (typeof id !== "string" || !UUID.test(id) || !validName(displayName)) return null;
  if (color !== undefined && (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))) return null;
  if (avatar === undefined && color === undefined) return null;
  if (avatar !== undefined && !isAvatar(avatar)) return null;
  // Only legacy profiles carried a color. A new custom name can even match the old default.
  const legacyDefault = color && displayName === `Guest ${id.slice(0, 4).toUpperCase()}`;
  const name = legacyDefault ? guestName(id) : withoutEmoji(displayName).trim() || guestName(id);
  return { id, displayName: name, avatar: avatar ?? defaultAvatar(id) };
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
