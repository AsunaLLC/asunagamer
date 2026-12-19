---
name: manga-script
description: Use when writing or revising a Mewtex manga chapter script (story, page-by-page panel layouts, dialogue, SFX) under manga/<chapter>/script.md, or when writing any line Mewtex or another character says in the manga. Covers the cast, Mewtex's manga voice, how Purrhaps must be described, page-turn pacing, right-to-left layout conventions and the content rules. Stage 1 of 4; then manga-panel-art, manga-in-world-text and manga-page-layout.
---

# Manga script and Mewtex's voice

A chapter is an 8-ish page black-and-white manga (right-to-left, tankobon page) starring
Mewtex. The script is the contract for every later stage: art prompts, page specs and
lettering are built from it, so it has to say **what each panel shows, from where, how big,
and exactly what is said**. The worked example is `manga/rinse-cycle/script.md` (read it
first; copy its structure).

The pipeline:

| Stage | Skill | Output |
| --- | --- | --- |
| 1 | `manga-script` (this) | `manga/<chapter>/script.md` |
| 2 | `manga-panel-art` | `refs/` model sheets, `art/pN-M.png` per panel |
| 3 | `manga-in-world-text` | `bake_jobs.py`, `art/baked/` |
| 4 | `manga-page-layout` | `pages/N.js`, `export/page-N.png`, `export/<chapter>.pdf` |

Only the text (script, page specs, bake jobs) is committed. `refs/`, `art/` and `export/` are
local only and gitignored: copy a chapter's art and model sheets in before rendering, and never
commit images (`manga/README.md`).

## Inputs and outputs

- **In:** a premise (or the user's idea), the cast below, Purrhaps facts from the repo.
- **Out:** `manga/<chapter>/script.md` using `templates/script-template.md`: premise and
  tone, cast, whole-chapter layout and lettering conventions, then per page: purpose, an ASCII
  thumbnail drawn as the page appears (panel 1 top right), and per panel: size/shape, camera,
  art, tone, lettering (balloon type + exact text, SFX). End with key-art candidates and a
  revision log.

## Cast

- **Mewtex.** Calico cat, round glasses, teal eyes, purple scarf with a paw-print clasp,
  barrette, slim tapered jointed legs ending in soft paws (the approved "Moonshift" design;
  colour refs `manga/rinse-cycle/refs/mewtex-actions.png`, `mewtex-moods.png`). Writes the
  three daily Purrhaps puzzles. Repo bio: `packages/theme/src/character.ts`.
- **Noa Kestrel.** 21, third-year architecture student, adult. Sleepy, kind, quick to grin,
  laugh ends in a snort. Oversized hoodie, two-tone shaggy bob, pencil behind ear, bobby pin,
  plasters on fingertips. Cute and likeable, **never sexualised**.
- Extras get one trait and one beat (Dez, the asleep night-shift nurse, wakes for one panel).

## Mewtex's voice in the manga

The game UI voice (`packages/theme/src/voice.ts`) is a smug computer-cat. In the manga the
user wants it **"like 1% more serious and 1% less nerdy"**: same smugness, dryer and more
grounded. The first lettering pass was called "kinda cringe". Rules:

- **No catchphrases or tech jargon as jokes.** "Critical error" and "Edge case" were cut.
  No "bug", "compile", "ship it", "human" in manga dialogue.
- **Short, dry, understated.** Mewtex under-reacts and tries to keep its dignity:
  "I had it under control.", "It's a washing machine. I'll manage.", "...Long night.".
- **Smug shows in what it doesn't say.** Deflation beats are silent or one or two words
  ("...You beat me.").
- **One sincere line per chapter is allowed and should land quietly**
  ("...I like it when people come back.").
- Keep it a cat: it can curl up in a dryer, chase a coin, purr. The comedy is visual.
- Before/after examples: `references/voice.md`.

## Purrhaps must be described correctly

The user flagged "got today's in two" as wrong: Purrhaps is **not** solve-in-N.

- **Three puzzles a day**, each from a different game, played in order.
- Each puzzle gets a **tier**: Purrfect, Great, Good, Cleared, or Knocked off (a miss).
  Labels: `TIER_LABELS` in `packages/core/src/results.ts`.
- The three add up on the day's **Purr Meter**: up to 100 per puzzle, 300 total; passing
  **200** means you beat Mewtex (`packages/core/src/meter.ts`, `DAY_TARGET`).
- So players talk like: "Two Purrfects and a Great today. Meter says I beat you." /
  "Why is the third one always so hard?" / Mewtex: "Let's see you beat me today."
- A phone screen showing the game shows a puzzle board, "PUZZLE 1 of 3" and the Purr Meter.

Check the repo files above before writing; if the rules have changed, follow the code.

## Layout conventions (bake these into the script)

- **Right to left**, top to bottom; thumbnails drawn as the page appears (panel 1 top right).
  In a two-shot, **the first speaker stands on the right**; write who is on which side.
- **Page turns** after odd pages: page 1 stands alone (a left-hand page, since the book reads right to left), then spreads 2|3, 4|5, 6|7 with the even page on the right.
  Odd pages end on hooks; the payoff lands on the first panel after the turn.
- Gutters carry pacing: tight (2 mm) for action, wide (10 mm+) for silence and dread.
- Balloon types: smooth (speech), wobbly (mumble/small), spiky (shout), off-panel tail,
  borderless thought text, captions. SFX are hand-lettered and cross borders when loud.
- Tone language for the artist: night interiors in cool grey gradient tone, flashbacks with a
  rounded border and dot tone, warm moments in soft gradient with sparkles, shock beats in flat
  white with vertical gloom lines.
- Write panel shapes the layout engine can do: rectangles, diagonal/slash polygons, ovals,
  rounded insets, borderless bleeds, insets overlapping borders, art breaking the frame.
- Say which panels must leave **empty space for balloons** and where.
- Any sign, label or screen text in the art: write the exact words. It is baked onto the
  surface later (`manga-in-world-text`), never drawn by the image model.

## Content rules

- Original only: no imitation of a specific series, studio, artist or character; no real
  brands (generic, unbranded bottles; blank phone logos).
- Adults are drawn as adults; nobody is sexualised. Innuendo stays implied and PG-13, small
  in frame, carried by faces (the page 5 spill in Rinse Cycle is the model).
- No emoji anywhere in the lettering.

## Quality gate (before stage 2)

- [ ] Every panel has camera, art, size/shape and exact lettering.
- [ ] Every Mewtex line passes the voice rules; read them aloud. No catchphrases.
- [ ] Every game reference matches three puzzles, tiers and the Purr Meter.
- [ ] Page turns land on hooks; first speaker is on the right in two-shots.
- [ ] Sign/label/screen text is written out.
- [ ] Content rules hold. User approval on the script before generating art.
