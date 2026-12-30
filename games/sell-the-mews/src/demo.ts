/** The how-to-play walkthrough, drawn with the game's own pieces and a made-up company (never a real story). */
import { el, type IntroOptions } from "@purrhaps/game-kit";
import { analyse, finalMoney, headlineMonths, moneySeries, type Puzzle } from "./logic";
import { drawChart, headlineCard, moneyLine, positionBadge } from "./view";

const months = Array.from({ length: 24 }, (_, i) => `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
const src = "https://en.wikipedia.org/wiki/Example";
/** Whisker Widgets: a rise, a slump after good news, then a comeback. */
const DEMO: Puzzle = {
  company: "Whisker Widgets",
  months,
  close: [20, 22, 25, 27, 30, 34, 33, 26, 21, 17, 15, 14, 13, 15, 18, 21, 24, 26, 25, 28, 31, 33, 35, 36],
  chapters: [
    [
      { month: months[2]!, text: "Whisker Widgets opens a new factory", tone: "good", source: src },
      { month: months[5]!, text: "Record sales of the Yarn-o-Matic", tone: "good", source: src },
      { month: months[7]!, text: "A rival cuts its prices", tone: "bad", source: src },
    ],
    [
      { month: months[10]!, text: "Yarn-o-Matic recall announced", tone: "bad", source: src },
      { month: months[12]!, text: "New boss takes over", tone: "neutral", source: src },
      { month: months[14]!, text: "Big order from a pet chain", tone: "good", source: src },
    ],
    [
      { month: months[17]!, text: "Widgets go on sale in Europe", tone: "good", source: src },
      { month: months[20]!, text: "A lawsuit is settled", tone: "neutral", source: src },
      { month: months[22]!, text: "Second factory opens", tone: "good", source: src },
    ],
  ],
  priceSource: "Made up for the demo",
  rules: 2,
};
const HM = headlineMonths(DEMO);
const SELL = HM[0]![1]!; // sell on the record-sales news
const BUY = HM[1]![1]!; // buy back when the new boss arrives

function header(stage: HTMLElement, chapter: number, holding: boolean) {
  const head = stage.appendChild(el("div", "chapter-head"));
  head.appendChild(el("h2", "chapter-title", `Chapter ${chapter} of 3`));
  head.appendChild(positionBadge(holding));
}

function cards(stage: HTMLElement, chapter: number, picked: Record<number, "sell" | "buy">, tap?: number) {
  const list = stage.appendChild(el("div", "headlines demo-headlines"));
  DEMO.chapters[chapter]!.forEach((h, i) => {
    const card = list.appendChild(headlineCard(h, i + 1, picked[i] ?? null));
    card.tabIndex = -1;
    if (i === tap) card.classList.add("kit-tap");
  });
}

export const INTRO: IntroOptions = {
  title: "Sell the Mews",
  tagline: "A real stock story in three chapters. Follow the headlines: sell before the bad news bites, buy back on the good.",
  rules: [
    "You own $100 of a real company's stock. Its story plays out in three chapters.",
    "Before each chapter, tap the headlines to act on: a tap sells, the next tap buys back, and so on. Each trade is at that month's closing price. Then tap Play chapter.",
    "Most headlines point the way the price went next: bad news to sell on, good news to buy back on.",
    "You're scored on how much of the best possible run you end with. Beat random moves to clear it.",
  ],
  demo: [
    {
      caption: "You own $100 of the stock. Here's chapter 1: its dated headlines, numbered on the chart.",
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        header(col, 1, true);
        col.appendChild(drawChart(DEMO, { through: 0, plan: [], upcoming: { months: HM[0]!, picked: [] }, until: 7 }, "Demo chart"));
        col.appendChild(moneyLine(100, 100));
      },
    },
    {
      caption: "Tap a headline to sell on it. You trade at that month's close, after the news.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        header(col, 1, true);
        cards(col, 0, { 1: "sell" }, 1);
      },
    },
    {
      caption: "Play chapter: the price draws in. You sold near the top. The shading shows when you held.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        header(col, 2, false);
        col.appendChild(drawChart(DEMO, { through: 7, plan: [SELL], upcoming: { months: HM[1]!, picked: [] }, animateFrom: 0, until: 15 }, "Demo chart"));
        col.appendChild(moneyLine(moneySeries(DEMO, [SELL])[7]!, moneySeries(DEMO, [])[7]!));
      },
    },
    {
      caption: "You're in cash now, so your next tap buys back. Move as often as you like.",
      duration: 3600,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        header(col, 2, false);
        cards(col, 1, { 1: "buy" }, 1);
      },
    },
    {
      caption: "Headlines can mislead: record sales came right before a slump. Read them, and the chart.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        col.appendChild(drawChart(DEMO, { through: 23, plan: [SELL, BUY] }, "Demo chart"));
      },
    },
    {
      caption: "Scored on how much of the best run's money you end with. Beat random moves to clear it.",
      duration: 3800,
      render(stage) {
        const col = stage.appendChild(el("div", "demo-col"));
        const you = finalMoney(DEMO, [SELL, BUY]);
        const best = analyse(DEMO).best;
        const p = col.appendChild(el("p", "money totals kit-pop"));
        p.append(el("span", "", "You: "), el("b", "", `$${Math.round(you)}`), el("span", "sep", " · "), el("span", "", "Best run: "), el("b", "", `$${Math.round(best)}`));
        col.appendChild(el("p", "demo-points kit-pop", `${Math.floor((100 * you) / best)}% of the best run`));
      },
    },
  ],
};

/** Stories under the original rules (no `rules`): the same walkthrough, with their three-move budget in the rules. */
export const LEGACY_INTRO: IntroOptions = {
  ...INTRO,
  rules: [
    INTRO.rules[0]!,
    "Before each chapter, tap the headlines to act on: first a sell, then a buy back, then a sell. 3 moves in all, each at that month's closing price. Then tap Play chapter.",
    INTRO.rules[3]!,
  ],
  demo: INTRO.demo.map((step) =>
    step.caption.includes("as often as you like") ? { ...step, caption: "You're in cash now, so your next move buys back. You have 3 moves for the whole story." } : step,
  ),
};
