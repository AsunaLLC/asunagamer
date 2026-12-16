import "@purrhaps/play/style.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { INTRO } from "./demo";
import { basket, PASS_ACCURACY, parsePrice, rounds, summarize } from "./logic";
import { finalCard, itemCard, priceField, receipt } from "./view";

start(rounds, (seed, saved, client, { introButton }) => {
  const guesses: number[] = [];
  if (saved !== null) {
    if (!Array.isArray(saved) || saved.length > rounds ||
      !saved.every((g) => Number.isInteger(g) && g > 0 && g < 1000000)) throw new Error("Invalid price history.");
    guesses.push(...saved);
  }
  const items = basket(seed);
  const prices = items.map((i) => i.cents);
  const main = document.querySelector("main")!;
  const bill = element("section", "", "bill");
  const prompt = element("section", "", "prompt");
  const error = element("p", "", "gold");
  error.setAttribute("role", "alert");
  const input = element("input", "");
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.placeholder = "0.00";
  input.setAttribute("aria-label", "Your estimate in US dollars");
  const submit = element("button", "Check price", "primary");
  const field = priceField(input);
  const top = element("div", "", "top");
  if (introButton) top.append(introButton);
  top.append(element("p", "US city average · Dec 2024"));
  main.append(top, prompt, bill,
    element("p", "Source: US Bureau of Labor Statistics. Prices rounded to the nearest cent.", "source"));
  bill.setAttribute("aria-live", "polite");

  function finish() {
    const { outcome, tries, score, perfect, scoreLabel, shareBody } = summarize(guesses, prices);
    client.complete({ outcome, tries, score, perfect, scoreLabel, shareBody });
  }

  function render() {
    const item = items[guesses.length];
    prompt.replaceChildren();
    if (item) {
      prompt.append(...itemCard(item.name, item.unit, guesses.length), field, error, submit);
      input.value = "";
      error.textContent = "";
    } else {
      prompt.append(...finalCard(guesses, prices, seed));
    }
    bill.replaceChildren();
    if (!guesses.length) {
      bill.append(element("p", `Closer estimates earn more. Average ${PASS_ACCURACY}% accuracy or better to beat Mewtex.`));
      return;
    }
    bill.append(receipt(guesses.map((guess, i) => ({ name: items[i]!.name, guess, price: prices[i]! }))));
  }

  submit.onclick = () => {
    const cents = parsePrice(input.value);
    if (cents === null) {
      error.textContent = "Enter a positive amount, like 2.49.";
      input.focus();
      return;
    }
    guesses.push(cents);
    client.saveState([...guesses]);
    client.reportGuess(guesses.length);
    input.blur();
    render();
    if (guesses.length === rounds) finish();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.repeat) submit.click();
  };
  render();
  if (guesses.length === rounds) finish();
}, { intro: INTRO });
