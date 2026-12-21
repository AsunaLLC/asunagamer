import { grade } from "@purrhaps/play/grade";
import "@purrhaps/play/style.css";
import "@purrhaps/game-kit/verdict.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { currentUnits, onUnitsChange, playSound } from "@purrhaps/sdk/game";
import { INTRO } from "./demo";
import { itemLabel, parsePuzzle } from "./content";
import { VERDICT_WORDS } from "@purrhaps/theme";
import { accuracy, band, CHANCE_ACCURACY, CLOSE_ACCURACY, parsePrice, rounds, SPOT_ACCURACY, summarize } from "./logic";
import { dollars, itemCard, priceField, receipt, reviewHeading } from "./view";

start(rounds, parsePuzzle, (puzzle, saved, client, { introButton }) => {
  const guesses: number[] = [];
  if (saved !== null) {
    if (!Array.isArray(saved) || saved.length > rounds ||
      !saved.every((g) => Number.isInteger(g) && g > 0 && g < 1000000)) throw new Error("Invalid price history.");
    guesses.push(...saved);
  }
  const items = puzzle.items;
  const prices = items.map((i) => i.cents);
  const main = document.querySelector("main")!;
  const bill = element("section", "", "bill");
  const prompt = element("section", "", "prompt");
  const error = element("p", "", "gold");
  error.setAttribute("role", "alert");
  error.id = "price-check-error";
  const input = element("input", "");
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.placeholder = "0.00";
  input.setAttribute("aria-label", "Your estimate in US dollars");
  input.setAttribute("aria-describedby", error.id);
  input.enterKeyHint = "go";
  const submit = element("button", "Check price", "primary");
  const field = priceField(input);
  // The item card is one idea (related), and so is the price box with its button; the two sit a group apart.
  const head = element("div", "", "item");
  // The item and its size: kept on screen with the price box while the phone keyboard is up.
  head.dataset.keyboardContext = "";
  const entry = element("div", "", "entry");
  entry.append(field, error, submit);
  const top = element("div", "", "top");
  if (introButton) top.append(introButton);
  top.append(element("p", puzzle.market));
  main.append(top, prompt, bill,
    element("p", `Source: ${puzzle.source}`, "source"));
  // Each check's outcome is read out once here, rather than the whole receipt again.
  const live = document.body.appendChild(element("div", "", "pc-sr"));
  live.setAttribute("role", "status");
  const SAID = { spot: VERDICT_WORDS.right, close: VERDICT_WORDS.close, off: VERDICT_WORDS.wrong };

  /** The item's size, redrawn in place (keeping what the player typed) when their units change. */
  let sizeLine: HTMLElement | null = null;
  onUnitsChange((units) => {
    const item = items[guesses.length];
    if (item && sizeLine) sizeLine.textContent = itemLabel(item, units);
  });

  function finish() {
    const s = summarize(guesses, prices);
    client.complete({ ...grade(s), tries: s.tries, scoreLabel: s.scoreLabel, shareBody: s.shareBody });
  }

  /** The heading of what's on screen now: the next item's name, or the review's title. */
  function render(): HTMLElement {
    const item = items[guesses.length];
    let heading: HTMLElement;
    prompt.replaceChildren();
    if (item) {
      const card = itemCard(item.name, itemLabel(item, currentUnits()), guesses.length);
      sizeLine = card[2] ?? null;
      head.replaceChildren(...card);
      prompt.append(head, entry);
      input.value = "";
      error.textContent = "";
      input.removeAttribute("aria-invalid");
      heading = card[1]!;
    } else {
      sizeLine = null;
      heading = prompt.appendChild(reviewHeading());
    }
    bill.replaceChildren();
    if (!guesses.length) {
      bill.append(element("p", `Each item scores 100% minus how far off you are. Average over ${CHANCE_ACCURACY}% to clear it.`));
      return heading;
    }
    bill.append(receipt(guesses.map((guess, i) => ({ name: items[i]!.name, guess, price: prices[i]! }))));
    return heading;
  }

  submit.onclick = () => {
    const cents = parsePrice(input.value);
    if (cents === null) {
      error.textContent = "Enter a positive amount, like 2.49.";
      input.setAttribute("aria-invalid", "true");
      input.focus({ preventScroll: true });
      return;
    }
    guesses.push(cents);
    const hit = accuracy(cents, prices[guesses.length - 1]!);
    playSound(hit >= SPOT_ACCURACY ? "correct" : hit >= CLOSE_ACCURACY ? "close" : "wrong");
    client.saveState([...guesses]);
    client.reportGuess(guesses.length);
    const hadFocus = main.contains(document.activeElement);
    input.blur();
    const heading = render();
    const n = guesses.length;
    const next = n === rounds ? "All items checked." : `Item ${n + 1} of ${rounds}.`;
    live.textContent = `${items[n - 1]!.name}: you guessed ${dollars(cents)}, the price was ${dollars(prices[n - 1]!)}. ${hit.toFixed(1)}%, ${SAID[band(hit)].toLowerCase()}. ${next}`;
    // Keyboard and screen reader players land on what comes next; the heading takes focus without a ring.
    if (hadFocus) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    if (guesses.length === rounds) finish();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.repeat) submit.click();
  };
  render();
  if (guesses.length === rounds) finish();
}, { intro: INTRO });
