export const MOODS = ["smug", "won", "lost", "napping", "error"] as const;
export type Mood = (typeof MOODS)[number];

const ink = "#211d49";
const cream = "#fff6ec";
const orange = "#ffae50";
const pink = "#ff809b";
const shadow = "#cbc1e3";
const mint = "#60dfd1";
const violet = "#9471ff";

function eye(mood: Mood, side: number) {
  switch (mood) {
    case "won":
      return `<path d="M-26-11L-22-6L23-25M20 3L-17 6L18 15"/><ellipse cx="22" cy="21" rx="9" ry="5" fill="${mint}" stroke="none"/>`;
    case "lost":
      return `<path d="M-31 10Q0-24 31 10" stroke-width="10"/>`;
    case "napping":
      return `<path d="M-26 0Q0 23 26 0"/>`;
    case "error":
      return `<path d="M-16-16L16 16M-16 16L16-16"/>`;
    case "smug":
      return `<g stroke="none">
        <circle cy="6" r="26" fill="${ink}"/>
        <path fill="${mint}" d="M-20 5C-14 18 11 19 20 2Q23 26 0 27Q-22 26-20 5"/>
        <circle cx="${-13 * side}" cy="-1" r="7" fill="white"/>
        <circle cx="${11 * side}" cy="12" r="3.3" fill="white"/>
        <path fill="${cream}" d="M-29-9L29-17V-28H-29Z"/>
      </g><path d="M-31-9Q1-10 32-18" stroke-width="9"/>`;
  }
}

const mouths: Record<Mood, string> = {
  smug: '<path d="M-20 31C-16 40-5 38 0 30C6 38 19 39 22 29"/>',
  won: '<path d="M-11 39Q0 27 11 39"/>',
  lost: `<path d="M-18 32H18Q0 72-18 32Z" fill="${pink}"/>`,
  napping: `<circle cy="37" r="6" fill="${pink}"/>`,
  error: '<path d="M-19 36Q-13 26-6 36T7 36T20 36"/>',
};

function ear(side: number, low: boolean) {
  return `<g transform="scale(${side} 1)${low ? " rotate(12 110 -50)" : ""}">
    <g class="pp-mewtex-ear">
      <path fill="${side < 0 ? orange : ink}" d="M39-87Q92-148 120-162Q130-167 134-154C147-113 151-59 140-26Z"/>
      <path fill="${pink}" stroke="none" d="M78-90Q101-126 117-137Q121-139 122-132Q130-95 123-56Z"/>
    </g>
  </g>`;
}

function cheek(side: number) {
  return `<g transform="scale(${side} 1)">
    <ellipse fill="${pink}" stroke="none" cx="91" cy="52" rx="22" ry="10" transform="rotate(-10 91 52)"/>
    <path d="M77 49l6 9m4-13 7 11m4-12 6 9" stroke="${cream}" stroke-width="3.5"/>
    <path d="M131 28Q151 25 171 35M130 45Q149 45 163 57" stroke-width="4.6" fill="none"/>
    <ellipse cx="65" cy="3" rx="50" ry="49"/>
  </g>`;
}

function head(mood: Mood) {
  const low = mood === "won" || mood === "napping";
  return `${ear(-1, low)}${ear(1, low)}
    <path d="M-146 5C-132-65-62-104 0-104C69-104 134-66 146 5L169 11Q164 22 152 29L164 34C125 82 60 99 0 99S-125 82-164 34L-152 29Q-164 22-169 11Z"/>
    <g stroke="none">
      <path fill="${orange}" d="M-142 5Q-122-86-17-100C-26-44-82-22-142 5"/>
      <path fill="${ink}" d="M56-97Q125-77 146 5C104-18 39-31 56-97"/>
      <path fill="${shadow}" d="M-140 53Q-23 118 137 55C65 110-82 112-140 53"/>
    </g>
    <g transform="translate(57 -75) rotate(19)">
      <rect x="-27" y="-10" width="54" height="20" rx="10" fill="${violet}" stroke-width="4.5"/>
      <path d="M-18-3H-4" stroke="white" stroke-width="3"/>
    </g>
    ${cheek(-1)}${cheek(1)}
    <path fill="none" d="M-18 4Q0-9 18 4"/>
    <g class="pp-mewtex-eyes" fill="none">
      <g transform="translate(-65 3) scale(-1 1)">${eye(mood, -1)}</g>
      <g transform="translate(65 3)">${eye(mood, 1)}</g>
    </g>
    <path fill="${ink}" stroke="none" d="M-9 17C-10 11 10 11 9 17Q6 23 0 24Q-6 23-9 17"/>
    <g fill="none" stroke-width="6">${mouths[mood]}</g>`;
}

const scarf = `<g class="pp-mewtex-scarf">
  <path fill="${violet}" d="M-19-12Q66-29 150-87Q145-44 116-18Q131-17 152-23C131 30 70 38-7 13Z"/>
  <path fill="${mint}" stroke="none" d="M43-10Q93-13 131-63Q110-14 56-4C42-1 38-6 43-10"/>
</g>`;

const clasp = `<rect x="-23" y="-19" width="46" height="38" rx="11" fill="${violet}" stroke-width="5.5"/>
  <g stroke="none"><ellipse cy="4" rx="9" ry="6"/>
  <circle cx="-8" cy="-6" r="3.5"/><circle cy="-9" r="3.5"/><circle cx="8" cy="-6" r="3.5"/></g>`;

function legs(side: number) {
  return `<g transform="translate(302 0) scale(${side} 1)">
    <path d="M75 432C123 413 156 473 134 511Q124 529 106 536C123 548 112 568 87 568H47L33 511Z"/>
    <path fill="${side > 0 ? orange : cream}" stroke="none" d="M75 436C123 417 151 473 131 509Q121 526 106 533Q86 519 51 535L36 510Z"/>
    <path fill="none" stroke-width="5" d="M106 536Q91 529 80 535M96 566Q100 556 95 551"/>
    <path d="M30 402C18 449 9 508 12 537C-4 560 5 590 35 590C71 590 76 556 55 536Q57 493 93 424Q103 397 94 376"/>
    <path fill="${side > 0 ? ink : orange}" stroke="none" d="M30 402Q24 427 22 458Q51 451 70 467L92 420Q101 393 94 376L60 360Z"/>
    <path fill="${shadow}" stroke="none" d="M9 561Q37 591 62 553Q63 584 36 586Q10 584 9 561"/>
    <path fill="none" stroke-width="5" d="M24 566Q27 576 22 586M46 566Q50 575 45 587"/>
  </g>`;
}

function sitting(mood: Mood) {
  return `<g class="pp-mewtex-tail">
    <path fill="${ink}" d="M410 498C514 483 568 420 544 358C514 393 481 366 505 324C535 274 598 292 603 374C608 463 538 547 420 548Z"/>
    <path fill="${orange}" stroke="none" d="M544 358C514 393 481 366 505 324Q532 284 571 310Q568 334 544 358"/>
  </g>
  <g class="pp-mewtex-body">
    <path stroke="none" d="M214 439Q201 378 229 330L374 327Q413 371 404 442L334 553H251Z"/>
    <path fill="${orange}" stroke="none" d="M201 437Q192 378 229 330L285 338L266 411L244 446Z"/>
    <path fill="${ink}" stroke="none" d="M404 436Q411 371 375 334L319 335L335 416L367 447Z"/>
    ${legs(-1)}${legs(1)}
    <path fill="none" d="M208 376Q214 354 230 332M396 376Q392 359 383 340"/>
  </g>
  <path fill="${violet}" d="M200 316Q304 357 393 306L393 347Q308 392 219 355Q201 348 200 316Z"/>
  <g transform="translate(344 349) rotate(-2)">${scarf}</g>
  <g class="pp-mewtex-head"><g transform="translate(286 238) rotate(-10)">${head(mood)}</g></g>
  <g transform="translate(346 349) rotate(-14)">${clasp}</g>`;
}

function sulking() {
  return `<g class="pp-mewtex-body">
    <path d="M253 227C380 139 462 112 536 169C607 224 573 334 429 346L275 348Z"/>
    <path fill="${ink}" stroke="none" d="M422 150Q421 190 458 209L505 152Q460 136 422 150"/>
    <path fill="${orange}" stroke="none" d="M448 264C420 191 482 103 556 189Q598 246 525 304Z"/>
  </g>
  <g class="pp-mewtex-tail">
    <path fill="${ink}" d="M575 220C650 255 623 371 495 368C452 368 427 356 430 330C439 262 558 336 575 220Z"/>
    <path fill="${orange}" stroke="none" d="M493 365C448 364 430 355 434 330Q438 296 481 295C504 306 511 343 493 365"/>
  </g>
  <path fill="${ink}" d="M108 272Q58 360 161 348L333 351Q386 341 353 239Z"/>
  <g transform="translate(337 286) rotate(-4)">${scarf}</g>
  <g class="pp-mewtex-head"><g transform="translate(209 229) rotate(3)">${head("won")}</g></g>
  <path fill="${violet}" d="M146 300Q205 327 268 301V342Q188 358 142 336Z"/>
  <g transform="translate(207 329) rotate(3)">${clasp}</g>
  <g transform="translate(207 0)">${[-1, 1].map((side) => `<g transform="scale(${side} 1)">
    <path d="M19 336C10 290 74 282 93 318Q105 343 81 351Q30 363 19 336Z"/>
    <path fill="none" stroke-width="5" d="M37 351Q34 341 41 334M24 343Q23 332 27 329"/>
  </g>`).join("")}</g>`;
}

const attributes = `xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" fill="${cream}" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;

export function mascotHeadSvg(): string {
  return `<svg ${attributes} viewBox="-180 -175 360 288">${head("smug")}</svg>`;
}

/** Keep the same square slot for every mood, including the low, curled-up sulk. */
export function mascotSvg(mood: Mood): string {
  const won = mood === "won";
  return `<svg ${attributes} class="${won ? "pp-sulk" : mood === "smug" ? "pp-idle" : "pp-rest"}" viewBox="${won ? "15 -91 620 620" : "60 16 610 610"}">${won ? sulking() : sitting(mood)}</svg>`;
}

/** A paw print in currentColor, used for lives and streaks. */
export const PAW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><ellipse cx="12" cy="16" rx="6" ry="5"/><circle cx="5" cy="10" r="2.6"/><circle cx="9.5" cy="5.5" r="2.6"/><circle cx="14.5" cy="5.5" r="2.6"/><circle cx="19" cy="10" r="2.6"/></svg>`;
