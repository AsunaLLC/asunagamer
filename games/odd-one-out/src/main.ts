import "@purrhaps/play/style.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { revealInPage } from "@purrhaps/sdk/game";
import { pickLine } from "@purrhaps/theme";
import { INTRO } from "./demo";
import { parsePuzzle } from "./content";
import { count, marks, restoreState, review, summarize, WIN_AT } from "./logic";
import { choiceGrid, reviewList, roundTracker } from "./view";

start(count, parsePuzzle, (puzzle, saved, client, { introButton, seed }) => {
  const questions = puzzle.rounds;
  const { picks, ...rest } = restoreState(puzzle, saved);
  let revealed = rest.revealed;
  let selected: string | undefined;
  // A finished puzzle reopens on the review of every round.
  let reviewing = picks.length === count;
  const main = document.querySelector("main")!;

  function complete(delay: number) {
    const { points: _, ...result } = summarize(puzzle, picks);
    const send = () => client.complete(result);
    if (delay) setTimeout(send, delay);
    else send();
  }

  function lockIn() {
    if (selected === undefined) return;
    picks.push(selected);
    selected = undefined;
    revealed = true;
    client.saveState({ picks, revealed });
    // Every round is played, so there are no lives to count down.
    client.reportGuess(picks.length, { livesLeft: null });
    render();
    // Let the last reveal land before the host shows the result.
    if (picks.length === count) complete(900);
  }

  function bar() {
    const row = element("div", "", "play-bar");
    if (introButton) row.append(introButton);
    return row;
  }

  function render(reveal = true) {
    if (reviewing) renderReview();
    else renderRound();
    // Bring the new round (or the top of the review) on screen. The host page scrolls, not the frame.
    if (reveal) {
      const { top, bottom } = main.getBoundingClientRect();
      revealInPage(top, bottom);
    }
  }

  function renderRound() {
    const results = marks(puzzle, picks);
    const points = results.filter(Boolean).length;
    const i = picks.length - Number(revealed);
    const question = questions[i]!;
    const heading = element("div", "", "row");
    heading.append(element("strong", `Round ${i + 1} of ${count}`), roundTracker(results, count));
    const title = element("h2", "Which one doesn’t belong?");
    const need = `You need ${WIN_AT} of ${count} right to win.`;
    const feedback = element("p", picks.length ? `${points} of ${picks.length} right so far. ${need}` : `Tap an item, then press Lock in. ${need}`);
    feedback.setAttribute("role", "status");
    const action = element("button", "Lock in", "primary");
    if (!revealed) {
      const choices = choiceGrid(question.choices, {
        selected,
        onSelect(choice) {
          selected = choice;
          action.disabled = false;
        },
      });
      action.disabled = selected === undefined;
      action.onclick = lockIn;
      main.replaceChildren(bar(), heading, title, choices, feedback, action);
      return;
    }
    title.textContent = results[i] ? "Correct!" : `Wrong: the odd one out was ${question.odd}.`;
    feedback.textContent = `${question.why} ${points} of ${picks.length} right so far.`;
    const done = picks.length === count;
    action.textContent = done ? "Review all rounds" : "Next round";
    action.onclick = () => {
      if (done) reviewing = true;
      else {
        revealed = false;
        client.saveState({ picks, revealed });
      }
      render();
    };
    main.replaceChildren(bar(), heading, title, choiceGrid(question.choices, { pick: picks[i], odd: question.odd }), feedback, action);
  }

  function renderReview() {
    const { outcome, points, scoreLabel } = summarize(puzzle, picks);
    const heading = element("div", "", "row");
    heading.append(element("strong", "All rounds"), roundTracker(marks(puzzle, picks), count));
    const verdict = outcome === "won"
      ? `You won: ${points} of ${count} right, and you needed ${WIN_AT}.`
      : `Not enough: ${points} of ${count} right, and you needed ${WIN_AT}.`;
    main.replaceChildren(
      bar(),
      heading,
      element("h2", scoreLabel),
      element("p", verdict, "verdict"),
      element("strong", pickLine(outcome, seed)),
      reviewList(review(puzzle, picks)),
    );
  }

  render(false);
  if (picks.length === count) complete(0);
}, { intro: INTRO });
