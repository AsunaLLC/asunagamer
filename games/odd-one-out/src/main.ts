import "@purrhaps/play/style.css";
import "./style.css";
import { element, lives, record, start } from "@purrhaps/play";
import { pickLine, SHARE_EMOJI } from "@purrhaps/theme";
import { count, marks, rounds } from "./logic";

start(count, (seed, saved, client) => {
  const questions = rounds(seed);
  const picks: string[] = [];
  let revealed = false;
  if (saved !== null) {
    if (!record(saved) || !Array.isArray(saved.picks) || typeof saved.revealed !== "boolean"
      || (saved.revealed && !saved.picks.length) || (!saved.revealed && saved.picks.length >= count)) {
      throw new Error("Invalid saved round.");
    }
    picks.push(...saved.picks);
    revealed = saved.revealed;
  }
  const main = document.querySelector("main")!;
  const feedback = element("p", "");
  feedback.setAttribute("role", "status");

  function render() {
    const results = marks(seed, picks);
    const points = results.filter(Boolean).length;
    const i = picks.length - Number(revealed);
    const question = questions[i]!;
    const heading = element("div", "", "row");
    heading.append(element("strong", `Round ${i + 1} of ${count}`), lives(count, picks.length));
    const choices = element("div", "", "choices");
    const title = element("h2", "Which one doesn’t belong?");
    main.replaceChildren(heading, title, choices, feedback);
    for (const choice of question.choices) {
      const button = element("button", choice);
      button.disabled = revealed;
      if (revealed && choice === question.odd) button.className = "correct";
      else if (revealed && choice === picks[i]) button.className = "wrong";
      button.onclick = () => {
        picks.push(choice);
        revealed = true;
        client.saveState({ picks, revealed });
        client.reportGuess(picks.length);
        render();
      };
      choices.append(button);
    }
    feedback.textContent = `Score: ${points} · Get four right to win.`;
    if (!revealed) return;
    title.textContent = results[i] ? "You caught it!" : `It was ${question.odd}.`;
    feedback.textContent = `${question.why} Score: ${points}/${picks.length}.`;
    if (picks.length === count) {
      const outcome = points >= 4 ? "won" : "lost";
      main.append(element("strong", pickLine(outcome, seed)));
      const grid = results.map((ok) => ok ? SHARE_EMOJI.hit : SHARE_EMOJI.miss).join("");
      client.complete({ outcome, tries: count, shareBody: `${points}/${count} correct\n${grid}` });
      return;
    }
    const next = element("button", "Next round", "primary");
    next.onclick = () => {
      revealed = false;
      client.saveState({ picks, revealed });
      render();
    };
    main.append(next);
  }
  render();
});
