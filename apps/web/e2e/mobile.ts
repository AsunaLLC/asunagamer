import type { Frame, Page } from "@playwright/test";

/** Phones the mobile audit runs on: the 320×560 minimum and a current iPhone. */
export const PHONES = {
  min: { viewport: { width: 320, height: 560 }, deviceScaleFactor: 2 },
  iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
} as const;

export interface MobileIssues {
  /** The page is wider than the screen (it scrolls sideways). */
  overflow: string[];
  /** Controls smaller than 44×44 CSS px. */
  smallTargets: string[];
  /** Text fields under 16px, which iOS zooms into on focus. */
  smallInputs: string[];
  /** Readable text under 12px. */
  tinyText: string[];
  /** Boxes that scroll inside the page instead of the page scrolling. */
  nestedScroll: string[];
  /** Controls hidden behind something else (a sticky bar, a sheet) even at the end of the page. */
  covered: string[];
}

/** Every check the mobile audit makes, so a spec can opt one out per game (`test.fixme`) without losing the rest. */
export type MobileCheck = keyof MobileIssues;

/**
 * Measure one document (the host page or a game frame) for the checkable
 * mobile rules. Runs in the page, so it must stay self-contained.
 */
async function measure(): Promise<MobileIssues> {
  const TARGET = 44;
  const describe = (el: Element) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
    const label = (el.getAttribute("aria-label") ?? (el as HTMLElement).innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
    return `${el.tagName.toLowerCase()}${id}${cls}${label ? ` "${label}"` : ""}`;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0 && !el.closest("[inert],[aria-hidden=true]");
  };
  const width = document.documentElement.clientWidth;
  const issues: MobileIssues = { overflow: [], smallTargets: [], smallInputs: [], tinyText: [], nestedScroll: [], covered: [] };

  // Clipped by an ancestor that hides or scrolls its overflow: not the page's overflow.
  const clipped = (el: Element) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== "visible") return true;
    }
    return false;
  };
  if (document.documentElement.scrollWidth > width + 1) {
    const wide = [...document.body.querySelectorAll("*")].filter(
      (el) => visible(el) && el.getBoundingClientRect().right > width + 1 && !clipped(el),
    );
    // Report the outermost offenders only.
    const outer = wide.filter((el) => !wide.some((o) => o !== el && o.contains(el)));
    issues.overflow.push(`page ${document.documentElement.scrollWidth}px wide on a ${width}px screen`, ...outer.slice(0, 5).map(describe));
  }

  const controls = document.querySelectorAll(
    'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=radio], [role=checkbox], [role=slider], [role=option], [tabindex]:not([tabindex="-1"])',
  );
  for (const el of controls) {
    if (!visible(el) || (el as HTMLButtonElement).disabled) continue;
    // A link inside a sentence is exempt (WCAG 2.5.8); so is a control wrapped in a big enough label or control.
    if (el.tagName === "A" && getComputedStyle(el).display === "inline" && el.parentElement?.closest("p, li")) continue;
    const r = el.getBoundingClientRect();
    const box = el.closest("label") ?? el.parentElement?.closest("button, a, [role=button], label") ?? el;
    const outer = box.getBoundingClientRect();
    const w = Math.max(r.width, outer.width);
    const h = Math.max(r.height, outer.height);
    if (Math.round(w) < TARGET || Math.round(h) < TARGET) issues.smallTargets.push(`${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);

    if (el.matches('input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=color]), textarea, select')) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) issues.smallInputs.push(`${describe(el)} ${size}px`);
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const tiny = new Set<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !node.textContent?.trim() || tiny.has(el) || !visible(el)) continue;
    if (el.closest("svg, .sr-only, .visually-hidden")) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 12) tiny.add(el);
  }
  issues.tinyText = [...tiny].slice(0, 8).map((el) => `${describe(el)} ${getComputedStyle(el).fontSize}`);

  for (const el of document.body.querySelectorAll("*")) {
    const s = getComputedStyle(el);
    if (!/(auto|scroll)/.test(s.overflowY) || !visible(el)) continue;
    if (el.scrollHeight > el.clientHeight + 1) issues.nestedScroll.push(`${describe(el)} ${el.clientHeight}/${el.scrollHeight}px`);
  }

  // Every control must be reachable: nothing fixed or sticky sits on it once it is scrolled into view.
  const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))));
  // With a modal open, only its own controls need to be reachable.
  const modal = document.querySelector("dialog:modal");
  const coverOf = (el: Element): Element | null => {
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 0), width - 1);
    const y = r.top + r.height / 2;
    if (r.top < 0 || r.bottom > window.innerHeight) return null;
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el)) return null;
    // Only covers pinned to the screen count; flowing siblings are a layout choice.
    let pinned: Element | null = hit;
    while (pinned && !/^(fixed|sticky)$/.test(getComputedStyle(pinned).position)) pinned = pinned.parentElement;
    return pinned;
  };
  const reachable = [...controls].filter((el) => visible(el) && (modal ? modal.contains(el) : !el.closest("[popover], dialog")));
  const suspects = new Set<Element>();
  for (const y of [0, document.documentElement.scrollHeight]) {
    window.scrollTo(0, y);
    await settle();
    for (const el of reachable) if (coverOf(el)) suspects.add(el);
  }
  for (const el of suspects) {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    await settle();
    const cover = coverOf(el);
    if (cover) issues.covered.push(`${describe(el)} under ${describe(cover)}`);
  }
  window.scrollTo(0, 0);
  return issues;
}

export async function measureDocument(target: Page | Frame): Promise<MobileIssues> {
  return target.evaluate(measure);
}

/** The puzzle's game frame (sandboxed, so Playwright reaches it as a frame, never the DOM). */
export function gameFrame(page: Page): Frame {
  const frame = page.frames().find((f) => f !== page.mainFrame() && f.parentFrame() === page.mainFrame());
  if (!frame) throw new Error("no game frame");
  return frame;
}

/** Issues as one readable line per problem, for assertion messages. */
export function report(issues: Partial<MobileIssues>): string[] {
  return Object.entries(issues).flatMap(([check, list]) => (list ?? []).map((line) => `${check}: ${line}`));
}

const SUBMIT = /^(lock in|pounce|run\b|build|submit|check|guess|putt|throw|shoot|fire|launch|drop|send|weigh|accuse|vote|answer|confirm|done|finish|give up|file|go\b|next\b|play\b|roll|bake|approve|reject)/i;
const NEVER = /how to play|reset|clear|start over|back to|hint|close|statistics|share|replay|pause|demo/i;
const LAST_RESORT = /^undo/i;
const WORDS = ["house", "stone", "bread", "light", "water", "green", "apple", "paris", "japan", "river"];
const NUMBERS = ["12", "1200", "5", "3.5", "40", "1990", "250", "0.8", "75000", "7"];

/**
 * Play a game to its end without knowing its rules: fill text boxes with
 * wrong-ish answers, press the game's submit-like button whenever it is
 * enabled, otherwise tap its other controls in turn. Most games end on a
 * loss this way, which is all the mobile audit needs: the finished review.
 * Returns false when it gave up (the game needs a real move it can't guess).
 */
export async function finishBlindly(page: Page, game: Frame, isFinished: () => Promise<boolean>, budget = 120): Promise<boolean> {
  let turn = 0;
  let lastSubmit = "";
  let stuck = 0;
  for (let i = 0; i < budget; i++) {
    if (await isFinished()) return true;
    try {
      const plan = await game.evaluate(
        ({ submit, never, last, words, numbers, turn }) => {
          const on = (el: Element) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && !el.closest("[inert],[hidden]") && !(el as HTMLButtonElement).disabled;
          };
          for (const input of document.querySelectorAll<HTMLInputElement>("input:not([type]), input[type=text], input[type=number], input[type=search], input[inputmode], textarea")) {
            if (on(input) && !input.readOnly) {
              const numeric = input.type === "number" || /numeric|decimal/.test(input.inputMode);
              const pool = numeric ? numbers : words;
              const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
              Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, pool[turn % pool.length]);
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.dispatchEvent(new Event("change", { bubbles: true }));
            }
          }
          for (const range of document.querySelectorAll<HTMLInputElement>("input[type=range]")) {
            if (!on(range)) continue;
            const min = Number(range.min || 0), max = Number(range.max || 100);
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(range, String(min + ((turn * 37) % 100) / 100 * (max - min)));
            range.dispatchEvent(new Event("input", { bubbles: true }));
            range.dispatchEvent(new Event("change", { bubbles: true }));
          }
          const controls = [...document.querySelectorAll("button, [role=button], [role=radio], [role=option], [role=checkbox], [role=gridcell][tabindex]")].filter(on);
          const named = controls.map((el) => ({ el, name: (el.getAttribute("aria-label") ?? (el as HTMLElement).innerText ?? "").trim().replace(/\s+/g, " ") }))
            .filter((c) => !new RegExp(never, "i").test(c.name));
          const mark = (el: Element) => { document.querySelectorAll("[data-blind]").forEach((e) => e.removeAttribute("data-blind")); el.setAttribute("data-blind", ""); };
          const primary = named.find((c) => new RegExp(submit, "i").test(c.name));
          const rest = named.filter((c) => c !== primary);
          const fresh = rest.filter((c) => !new RegExp(last, "i").test(c.name));
          const others = fresh.length ? fresh : rest;
          const canvas = [...document.querySelectorAll("canvas, svg[role=application], [data-drag]")].find(on);
          return { primary: primary ? (mark(primary.el), primary.name) : "", others: others.map((c) => c.name), canvas: !!canvas };
        },
        { submit: SUBMIT.source, never: NEVER.source, last: LAST_RESORT.source, words: WORDS, numbers: NUMBERS, turn },
      );
      turn++;
      if (plan.primary && !(plan.primary === lastSubmit && stuck >= 2)) {
        stuck = plan.primary === lastSubmit ? stuck + 1 : 0;
        lastSubmit = plan.primary;
        await game.locator("[data-blind]").tap({ timeout: 1500, force: true });
        await game.locator("input:focus, textarea:focus").press("Enter", { timeout: 300 }).catch(() => {});
      } else if (plan.others.length) {
        stuck = 0;
        lastSubmit = "";
        const name = plan.others[turn % plan.others.length]!;
        await game.evaluate((name) => {
          const el = [...document.querySelectorAll("button, [role=button], [role=radio], [role=option], [role=checkbox], [role=gridcell][tabindex]")]
            .find((e) => (e.getAttribute("aria-label") ?? (e as HTMLElement).innerText ?? "").trim().replace(/\s+/g, " ") === name);
          document.querySelectorAll("[data-blind]").forEach((e) => e.removeAttribute("data-blind"));
          el?.setAttribute("data-blind", "");
        }, name);
        await game.locator("[data-blind]").first().tap({ timeout: 1500, force: true });
      } else if (plan.canvas) {
        const box = (await game.locator("canvas, svg[role=application], [data-drag]").first().boundingBox())!;
        const x = box.x + box.width * (0.2 + ((turn * 13) % 60) / 100);
        const y = box.y + box.height * (0.2 + ((turn * 29) % 60) / 100);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 40, y + 60, { steps: 4 });
        await page.mouse.up();
      } else {
        await page.keyboard.press("Enter");
      }
    } catch {
      // A control moved or vanished mid-turn; look again.
    }
    await page.waitForTimeout(120);
  }
  return isFinished();
}
