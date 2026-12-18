// Stable IDs travel in profiles, backups and shared links. Keep the default order stable.
export const AVATARS = [
  "ginger", "tuxedo", "siamese", "silver", "black", "patches",
  "snow", "brown", "smoke", "peaches", "tortie", "seal",
] as const;

export type AvatarId = (typeof AVATARS)[number];

export function isAvatar(value: unknown): value is AvatarId {
  return AVATARS.some((id) => id === value);
}

export function defaultAvatar(playerId: string): AvatarId {
  return AVATARS[parseInt(playerId.slice(0, 8), 16) % AVATARS.length]!;
}
