import { element, lives, record, start } from "./game";
import { pickLine } from "@purrhaps/theme";
import { type Entry, pairs, permutation } from "./pairs";
import { seededShuffle } from "./shuffle";
import "./order.css";

export function orderGame(puzzle: (seed: number) => { title: string; entries: Entry[] }) {
  start(1, (seed, saved, client) => {
    const { title, entries } = puzzle(seed);
    const size = entries.length;
    const total = size * (size - 1) / 2;
    let order = seededShuffle(entries.map((_, i) => i), seed);
    if (pairs(order) === total) order.reverse();
    let locked = false;
    if (saved !== null) {
      if (!record(saved) || !permutation(saved.order, size) || typeof saved.locked !== "boolean") {
        throw new Error("Invalid saved order.");
      }
      order = saved.order;
      locked = saved.locked;
    }
    let selected = -1;
    const main = document.querySelector("main")!;
    main.className = "ordering";
    const hint = element("p", "");
    hint.setAttribute("role", "status");
    const list = element("ol", "");
    const lock = element("button", "Lock in order", "primary");
    const heading = element("h2", "", "row");
    main.append(heading, hint, list, lock);

    function render() {
      list.replaceChildren();
      heading.replaceChildren(title, lives(1, Number(locked)));
      hint.textContent = locked ? "Correct order shown. Your picks are on the left."
        : selected < 0 ? "Drag a handle or tap two rows to swap." : "Tap another row to swap, or tap again to cancel.";
      lock.hidden = locked;
      order.forEach((id, i) => {
        const li = element("li", "");
        const entry = entries[locked ? i : id]!;
        if (locked) {
          const position = order.indexOf(i);
          li.className = "answer";
          li.append(element("span", `#${position + 1}`, position === i ? "good" : "gold"),
            element("strong", entry.label), element("span", entry.value, "good"));
        } else {
          const row = element("button", "");
          const handle = element("span", "⠿", "handle");
          handle.setAttribute("aria-hidden", "true");
          row.setAttribute("aria-pressed", String(i === selected));
          row.append(element("span", String(i + 1), "rank"), element("span", entry.label), handle);
          row.onclick = () => {
            if (selected >= 0) {
              [order[i], order[selected]] = [order[selected]!, id];
              selected = -1;
              client.saveState({ order, locked });
            } else selected = i;
            render();
            list.querySelectorAll("button")[i]?.focus({ preventScroll: true });
          };
          handle.onpointerdown = (e) => {
            if (!e.isPrimary) return;
            handle.setPointerCapture(e.pointerId);
            let end = i;
            const rows = Array.from(list.children);
            handle.onpointermove = (move) => {
              if (!handle.hasPointerCapture(move.pointerId)) return;
              row.classList.add("dragging");
              row.style.transform = `translateY(${move.clientY - e.clientY}px)`;
              const step = rows[1]!.getBoundingClientRect().top - rows[0]!.getBoundingClientRect().top;
              end = Math.max(0, Math.min(size - 1, i + Math.round((move.clientY - e.clientY) / step)));
              rows.forEach((r, j) => r.classList.toggle("drop", j === end));
            };
            handle.onpointercancel = render;
            handle.onpointerup = () => {
              row.classList.remove("dragging");
              row.style.transform = "";
              rows[end]!.classList.remove("drop");
              if (end === i) return;
              order.splice(i, 1);
              order.splice(end, 0, id);
              selected = -1;
              client.saveState({ order, locked });
              render();
            };
          };
          li.append(row);
        }
        list.append(li);
      });
      if (locked) {
        const score = pairs(order);
        const outcome = score === total ? "won" : "lost";
        heading.replaceChildren(pickLine(outcome, seed), lives(1, 1));
        client.complete({ outcome, tries: 1, shareBody: `${score}/${total} pairs in order` });
      }
    }
    lock.onclick = () => {
      locked = true;
      client.saveState({ order, locked });
      client.reportGuess(1);
      render();
    };
    render();
  });
}
