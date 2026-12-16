import "@purrhaps/play/style.css";
import "./style.css";
import { element, lives, start } from "@purrhaps/play";
import { pickLine } from "@purrhaps/theme";
import { accuracy, basket, parsePrice, rounds, score } from "./logic";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

start(rounds, (seed, saved, client) => {
  const guesses: number[] = [];
  if (saved !== null) {
    if (!Array.isArray(saved) || saved.length > rounds ||
      !saved.every((g) => Number.isInteger(g) && g > 0 && g < 1000000)) throw new Error("Invalid price history.");
    guesses.push(...saved);
  }
  const items = basket(seed);
  const prices = items.map((i) => i.cents);
  const main = document.querySelector("main")!;
  const receipt = element("section", "");
  const prompt = element("section", "", "prompt");
  const error = element("p", "", "gold");
  error.setAttribute("role", "alert");
  const input = element("input", "");
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.placeholder = "0.00";
  input.setAttribute("aria-label", "Your estimate in US dollars");
  const submit = element("button", "Check price", "primary");
  const field = element("label", "$");
  field.append(input);
  main.append(element("p", "US city average · December 2024 · USD"), prompt, receipt,
    element("p", "Source: US Bureau of Labor Statistics. Prices rounded to the nearest cent.", "source"));
  receipt.setAttribute("aria-live", "polite");

  function render() {
    const item = items[guesses.length];
    prompt.replaceChildren();
    if (item) {
      const progress = element("p", `Item ${guesses.length + 1} of ${rounds}  `, "gold");
      progress.append(lives(rounds, guesses.length));
      prompt.append(progress, element("h2", item.name),
        element("p", item.unit), field, error, submit);
      input.value = "";
      error.textContent = "";
    } else {
      const result = `${score(guesses, prices)}% accuracy`;
      const outcome = guesses.every((g, i) => g === prices[i]) ? "won" : "lost";
      prompt.append(element("h2", pickLine(outcome, seed)), lives(rounds, rounds));
      client.complete({ tries: rounds, outcome, shareBody: result });
    }
    receipt.replaceChildren();
    if (!guesses.length) {
      receipt.append(element("p", "Closer estimates earn more. Your score is the average accuracy of all five prices."));
      return;
    }
    const header = element("div", "", "receipt");
    for (const title of ["Item", "Yours", "Actual", "Score"]) header.append(element("span", title));
    receipt.append(header);
    guesses.forEach((guess, i) => {
      const row = element("div", "", "receipt");
      const price = prices[i]!;
      row.append(element("span", items[i]!.name), element("span", dollars(guess)), element("strong", dollars(price)),
        element("span", `${accuracy(guess, price).toFixed(1)}%`, "good"));
      receipt.append(row);
    });
  }

  submit.onclick = () => {
    const cents = parsePrice(input.value);
    if (cents === null) {
      error.textContent = "Enter a positive amount, like 2.49.";
      input.focus();
      return;
    }
    guesses.push(cents);
    client.saveState(guesses);
    client.reportGuess(guesses.length);
    input.blur();
    render();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.repeat) submit.click();
  };
  render();
});
