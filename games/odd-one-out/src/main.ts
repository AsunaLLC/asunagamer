import "@purrhaps/play/style.css";
import "@purrhaps/game-kit/verdict.css";
import "./style.css";
import { element, start } from "@purrhaps/play";
import { playSound, revealInPage } from "@purrhaps/sdk/game";
import { INTRO } from "./demo";
import { parsePuzzle } from "./content";
import { count, marks, restoreState, review, summarize, WIN_AT } from "./logic";
import { choiceGrid, reviewList, roundTracker } from "./view";

start(count, parsePuzzle, (puzzle, saved, client, { introButton }) => {
  const questions = puzzle.rounds;
  const { picks, ...rest } = restoreState(puzzle, saved);
  let revealed = rest.revealed;
  let selected: string | undefined;
  // A finished puzzle reopens on the review of every round.
  let reviewing = picks.length === count;
  const main = document.querySelector("main")!;
  // One polite region for each round's outcome, created before anything is said into it.
  const live = document.body.appendChild(element("div", "", "ooo-sr"));
  live.setAttribute("role", "status");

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
    playSound(marks(puzzle, picks)[picks.length - 1] ? "correct" : "wrong");
    client.saveState({ picks, revealed });
    // Every round is played, so there are no lives to count down.
    client.reportGuess(picks.length, { livesLeft: null });
    render();
    const i = picks.length - 1;
    const question = questions[i]!;
    const points = marks(puzzle, picks).filter(Boolean).length;
    const verdict = marks(puzzle, picks)[i] ? "Correct!" : `Wrong: the odd one out was ${question.odd}.`;
    const end = picks.length === count ? " All rounds played." : "";
    live.textContent = `${verdict} ${question.why} ${points} of ${picks.length} right so far.${end}`;
    // Let the last reveal land before the host shows the result.
    if (picks.length === count) complete(900);
  }

  function bar() {
    const row = element("div", "", "play-bar");
    if (introButton) row.append(introButton);
    return row;
  }

  function render(reveal = true) {
    const hadFocus = main.contains(document.activeElement);
    // Each screen returns where focus goes when the player was using a control on the board.
    const focusTarget = reviewing ? renderReview() : renderRound();
    if (hadFocus) focusTarget?.focus({ preventScroll: true });
    // Bring the new round (or the top of the review) on screen. The host page scrolls, not the frame.
    if (reveal) {
      const { top, bottom } = main.getBoundingClientRect();
      revealInPage(top, bottom);
    }
  }

  function renderRound(): HTMLElement | null {
    const results = marks(puzzle, picks);
    const points = results.filter(Boolean).length;
    const i = picks.length - Number(revealed);
    const question = questions[i]!;
    const heading = element("div", "", "row");
    heading.append(element("strong", `Round ${i + 1} of ${count}`), roundTracker(results, count));
    const title = element("h2", "Which one doesn’t belong?");
    const need = `You need ${WIN_AT} of ${count} right to clear it.`;
    const feedback = element("p", picks.length ? `${points} of ${picks.length} right so far. ${need}` : `Tap an item, then press Lock in. ${need}`);
    const action = element("button", "Lock in", "primary");
    if (!revealed) {
      const choices = choiceGrid(question.choices, {
        selected,
        onSelect(choice) {
          selected = choice;
          playSound("select");
          action.disabled = false;
        },
      });
      action.disabled = selected === undefined;
      action.onclick = lockIn;
      main.replaceChildren(bar(), heading, title, choices, feedback, action);
      return choices.querySelector("button");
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
        live.textContent = `Round ${picks.length + 1} of ${count}.`;
      }
      render();
    };
    main.replaceChildren(bar(), heading, title, choiceGrid(question.choices, { pick: picks[i], odd: question.odd }), feedback, action);
    return action;
  }

  function renderReview(): HTMLElement {
    // The host's results sheet shows the tier, score line and Mewtex's reaction; this is just the puzzle.
    const heading = element("div", "", "row");
    heading.append(element("strong", "All rounds"), roundTracker(marks(puzzle, picks), count));
    const list = reviewList(review(puzzle, picks));
    list.tabIndex = -1;
    main.replaceChildren(bar(), heading, list);
    return list;
  }


  render(false);
  if (picks.length === count) complete(0);
}, { intro: INTRO });
