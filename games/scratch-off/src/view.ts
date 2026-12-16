/** DOM pieces shared by the game and its how-to-play demo. */
import { el } from "@purrhaps/game-kit";
import { PAW_SVG } from "@purrhaps/theme";
import type { Source, Token } from "./logic";

export interface ParagraphOptions {
  /** "play" draws stickers; "review" uncovers everything and marks what was scratched. */
  mode: "play" | "review";
  scratched: ReadonlySet<number>;
  selected?: number | null;
  /** A sticker scratched just now, which gets the peel-off animation. */
  fresh?: number | null;
  onPick?(blank: number): void;
}

function sizeWord(length: number): string {
  return length <= 5 ? "short" : length <= 10 ? "medium" : "long";
}

/** Each sticker sits at its own slight angle, the same on every visit. */
const tilt = (i: number) => `${((i * 37) % 7) - 3}deg`;

function pawMark(): HTMLSpanElement {
  const mark = el("span", "paw-mark");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = PAW_SVG; // static constant from the theme
  return mark;
}

/** The pink paw sticker covering a word: a button in play, a peeling decoration when just scratched. */
function stickerFace(node: HTMLElement): void {
  node.append(pawMark(), el("span", "corner"));
}

/** The redacted paragraph. Stickers are buttons sized by the hidden word's length. */
export function paragraph(tokens: Token[], opts: ParagraphOptions): HTMLParagraphElement {
  const p = el("p", `para ${opts.mode}`);
  const total = tokens.filter((t) => t.kind === "blank").length;
  let answers = 0;
  for (const t of tokens) {
    if (t.kind === "text") {
      p.appendChild(document.createTextNode(t.text));
    } else if (t.kind === "answer") {
      if (opts.mode === "play") {
        const lock = p.appendChild(el("span", "lock", "?"));
        lock.style.setProperty("--tilt", tilt(answers++ + 3));
        lock.setAttribute("role", "img");
        lock.setAttribute("aria-label", "the answer, under a locked sticker");
      } else {
        p.appendChild(el("span", "word answer kit-pop", t.text));
      }
    } else if (opts.mode === "review" || opts.scratched.has(t.index)) {
      const scratched = opts.scratched.has(t.index);
      const word = p.appendChild(el("span", `word ${scratched ? "scratched" : "kept"}`, t.text));
      if (!/\s/.test(t.text)) word.classList.add("whole");
      if (t.index === opts.fresh) {
        word.classList.add("fresh");
        const peel = word.appendChild(el("span", "peel"));
        peel.setAttribute("aria-hidden", "true");
        peel.style.setProperty("--tilt", tilt(t.index));
        stickerFace(peel);
      }
    } else {
      const sticker = p.appendChild(el("button", "sticker"));
      sticker.type = "button";
      sticker.style.setProperty("--len", String(Math.max(2, t.text.length)));
      sticker.style.setProperty("--tilt", tilt(t.index));
      stickerFace(sticker);
      const picked = opts.selected === t.index;
      sticker.classList.toggle("selected", picked);
      sticker.setAttribute("aria-pressed", String(picked));
      sticker.setAttribute("aria-label", `Paw sticker ${t.index + 1} of ${total}, ${sizeWord(t.text.length)}`);
      sticker.dataset.blank = String(t.index);
      const pick = opts.onPick;
      if (pick) sticker.addEventListener("click", () => pick(t.index));
      else sticker.tabIndex = -1;
    }
  }
  return p;
}

/** A small paw drawn from the theme's SVG, for buttons and labels. */
export function pawIcon(): HTMLSpanElement {
  const icon = el("span", "paw-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = PAW_SVG; // static constant from the theme
  return icon;
}

/** The text box and pounce button, also drawn (inert) in the demo. */
export function guessRow(): { node: HTMLElement; input: HTMLInputElement; button: HTMLButtonElement } {
  const node = el("div", "guess-row");
  const input = node.appendChild(el("input", "guess-input"));
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "Name the article";
  input.enterKeyHint = "go";
  input.maxLength = 80;
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("aria-label", "Your guess: the article's name");
  const button = node.appendChild(el("button", "kit-btn primary pounce", "Pounce"));
  button.type = "button";
  return { node, input, button };
}

/** Swatches explaining the review colours. */
export function legend(): HTMLElement {
  const node = el("p", "legend");
  for (const [cls, label] of [
    ["scratched", "scratched"],
    ["kept", "not scratched"],
    ["answer", "the answer"],
  ] as const) {
    const item = node.appendChild(el("span", "legend-item"));
    item.appendChild(el("span", `swatch ${cls}`));
    item.appendChild(document.createTextNode(label));
  }
  return node;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "2026-11-15" → "15 November 2026", the same everywhere (no locale). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1] ?? ""} ${y}`;
}

/** CC BY-SA credit. Links can't open from the sandbox, so the address is plain, selectable text. */
export function credit(source: Source): HTMLElement {
  const node = el("footer", "credit");
  node.appendChild(el("b", "", "Text credit. "));
  node.appendChild(
    document.createTextNode(
      `From the Wikipedia article “${source.title}”, revision ${source.revisionId} of ${formatDate(source.revisionDate)}, by Wikipedia contributors, licensed under ${source.license}. ${source.changes} `,
    ),
  );
  node.appendChild(el("span", "address", source.url.replace(/^https:\/\//, "")));
  node.appendChild(document.createTextNode(" · "));
  node.appendChild(el("span", "address", source.licenseUrl.replace(/^https:\/\//, "")));
  return node;
}
