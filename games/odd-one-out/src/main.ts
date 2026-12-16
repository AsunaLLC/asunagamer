import "@purrhaps/play/style.css";
import "./style.css";
import { element, lives, start } from "@purrhaps/play";
import { pickLine } from "@purrhaps/theme";
import { INTRO } from "./demo";
import { parsePuzzle } from "./content";
import { count, marks, restoreState, review, summarize, WIN_AT } from "./logic";
import { choiceGrid, markRow, reviewList } from "./view";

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

  function pounce() {
    if (selected === undefined) return;
    picks.push(selected);
    selected = undefined;
    revealed = true;
    client.saveState({ picks, revealed });
    client.reportGuess(picks.length);
    render();
    // Let the last reveal land before the host shows the result.
    if (picks.length === count) complete(900);
  }

  function bar() {
    const row = element("div", "", "play-bar");
    if (introButton) row.append(introButton);
    return row;
  }

  function render() {
    if (reviewing) renderReview();
    else renderRound();
    window.scrollTo(0, 0);
  }

  function renderRound() {
    const results = marks(puzzle, picks);
    const points = results.filter(Boolean).length;
    const i = picks.length - Number(revealed);
    const question = questions[i]!;
    const heading = element("div", "", "row");
    heading.append(element("strong", `Round ${i + 1} of ${count}`), lives(count, picks.length));
    const title = element("h2", "Which one doesn’t belong?");
    const feedback = element("p", `Score: ${points} · Catch ${WIN_AT} misfits to win.`);
    feedback.setAttribute("role", "status");
    const action = element("button", "Pounce!", "primary");
    if (!revealed) {
      const choices = choiceGrid(question.choices, {
        selected,
        onSelect(choice) {
          selected = choice;
          action.disabled = false;
        },
      });
      action.disabled = selected === undefined;
      action.onclick = pounce;
      main.replaceChildren(bar(), heading, title, choices, feedback, action);
      return;
    }
    title.textContent = results[i] ? "You caught it!" : `It was ${question.odd}.`;
    feedback.textContent = `${question.why} Score: ${points}/${picks.length}.`;
    const done = picks.length === count;
    action.textContent = done ? "See every round" : "Next round";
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
    const { outcome, scoreLabel } = summarize(puzzle, picks);
    const heading = element("div", "", "row");
    heading.append(element("strong", "Every round"), markRow(marks(puzzle, picks), scoreLabel));
    main.replaceChildren(
      bar(),
      heading,
      element("h2", scoreLabel),
      element("strong", pickLine(outcome, seed)),
      reviewList(review(puzzle, picks)),
    );
  }

  render();
  if (picks.length === count) complete(0);
}, { intro: INTRO });
