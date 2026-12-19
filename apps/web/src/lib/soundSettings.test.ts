import { describe, expect, it } from "vitest";
import { DEFAULT_SOUND, parseSoundSettings, toggleAllSound } from "./soundSettings";

describe("sound settings", () => {
  it("defaults to everything on, and reads what was saved", () => {
    expect(parseSoundSettings(null)).toEqual(DEFAULT_SOUND);
    expect(parseSoundSettings('{"effects":false,"music":true}')).toEqual({ effects: false, music: true });
    expect(parseSoundSettings('{"music":false}')).toEqual({ effects: true, music: false });
  });

  it("falls back to the defaults on anything unreadable", () => {
    for (const raw of ["", "not json", "null", "3", '{"effects":"no"}']) {
      expect(parseSoundSettings(raw)).toEqual(DEFAULT_SOUND);
    }
  });

  it("mutes everything with one tap, and turns everything back on only when all is off", () => {
    expect(toggleAllSound({ effects: true, music: true })).toEqual({ effects: false, music: false });
    expect(toggleAllSound({ effects: false, music: true })).toEqual({ effects: false, music: false });
    expect(toggleAllSound({ effects: false, music: false })).toEqual({ effects: true, music: true });
  });
});
