import type { HostFont } from "@purrhaps/sdk";
import { FONT_FAMILY, FONT_WEIGHT, fontFileUrl } from "@purrhaps/theme/font";

let pending: Promise<HostFont[]> | null = null;

/**
 * The brand font, for games. It is the very file the host's own CSS loads
 * (@purrhaps/theme/font.css), so this is normally an HTTP cache hit, and
 * every game reuses it instead of shipping its own copy. Browser only.
 */
export function hostFonts(): Promise<HostFont[]> {
  pending ??= fetch(fontFileUrl())
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then(
      (data): HostFont[] => [{ family: FONT_FAMILY, data, weight: FONT_WEIGHT, style: "normal" }],
      () => {
        pending = null;
        return [];
      },
    );
  return pending;
}
