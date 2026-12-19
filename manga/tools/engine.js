// Manga page engine: builds one 1600x2400 SVG page from a spec (window.PAGE).
// Loaded by page.html?ch=<chapter dir URL>&p=<page>; panel `img` paths in specs are relative to the chapter dir.
// Page size: spec `size: [w, h]` (e.g. [1536, 2048] for a 3:4 social image), default 1600x2400.
const [W, H] = (window.PAGE && window.PAGE.size) || [1600, 2400], NS = 'http://www.w3.org/2000/svg';
const FONT = { talk: 'Talk', talkB: 'TalkB', talkI: 'TalkI', bang: 'Bang', brush: 'Brush', mew: 'Mew' };
let uid = 0;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
const pts = p => p.map(q => q.join(',')).join(' ');
function bbox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

const imgs = {};
const REG = {};
// image-fraction -> page coords for a registered panel
function P(id, fx, fy) { const r = REG[id], pl = r.pl; if (pl.flip) fx = 1 - fx; return [pl.x + fx * pl.w, pl.y + fy * pl.h]; }
window.P = P;
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(imgs[src] = i); i.onerror = () => rej(src); i.src = src; });
}

const measureCtx = document.createElement('canvas').getContext('2d');
function textW(str, size, font) { measureCtx.font = `${size}px ${font}`; return measureCtx.measureText(str).width; }

// Place a panel image: cover (default) or contain, with focus point, zoom, rotation and offset.
function placement(p, b) {
  const im = imgs[p.img], iw = im.naturalWidth, ih = im.naturalHeight;
  const fit = p.fit || 'cover';
  let s = fit === 'contain' ? Math.min(b.w / iw, b.h / ih) : Math.max(b.w / iw, b.h / ih);
  s *= p.zoom || 1;
  const w = iw * s, h = ih * s;
  const [fx, fy] = p.focus || [0.5, 0.5];
  let x = b.x + b.w / 2 - fx * w, y = b.y + b.h / 2 - fy * h;
  if (fit === 'cover' && !p.free) {
    x = Math.min(b.x, Math.max(b.x + b.w - w, x));
    y = Math.min(b.y, Math.max(b.y + b.h - h, y));
  }
  if (p.offset) { x += p.offset[0]; y += p.offset[1]; }
  return { x, y, w, h, rot: p.rot || 0, flip: !!p.flip, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
}
function drawImage(src, pl, parent, extra = {}) {
  let tf = pl.rot ? `rotate(${pl.rot} ${pl.cx} ${pl.cy})` : '';
  if (pl.flip) tf += ` translate(${2 * pl.x + pl.w} 0) scale(-1 1)`;
  const g = el('g', tf ? { transform: tf } : {}, parent);
  el('image', { href: src, x: pl.x, y: pl.y, width: pl.w, height: pl.h, preserveAspectRatio: 'none', filter: 'url(#bw)', ...extra }, g);
  return g;
}

function panel(svg, layers, p) {
  const poly = p.poly || rect(...p.rect);
  const b = bbox(poly);
  const id = 'c' + (uid++);
  const cp = el('clipPath', { id }, layers.defs);
  if (p.shape === 'ellipse') el('ellipse', { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2 }, cp);
  else if (p.shape === 'round') el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: p.radius || 60 }, cp);
  else el('polygon', { points: pts(poly) }, cp);
  if (p.halo) { // white separation ring for insets overlapping other panels
    const ha = { fill: '#fff', stroke: '#fff', 'stroke-width': p.halo * 2, 'stroke-linejoin': 'round' };
    if (p.shape === 'ellipse') el('ellipse', { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2, ...ha }, layers.art);
    else if (p.shape === 'round') el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: p.radius || 60, ...ha }, layers.art);
    else el('polygon', { points: pts(poly), ...ha }, layers.art);
  }
  const g = el('g', { 'clip-path': `url(#${id})` }, layers.art);
  if (p.id) REG[p.id] = { clip: `url(#${id})`, b, pl: null };
  el('rect', { x: b.x - 2, y: b.y - 2, width: b.w + 4, height: b.h + 4, fill: p.bg || '#fff' }, g);
  if (p.img) {
    const pl = placement(p, b);
    if (p.id) REG[p.id].pl = pl;
    const ig = drawImage(p.img, pl, g, p.filter ? { filter: `url(#${p.filter})` } : {});
    if (p.pops) for (const pop of p.pops) { // frame-breaking pieces: same art, clipped to a traced polygon in image px
      const pid = 'k' + (uid++), im = imgs[p.img], k = pl.w / im.naturalWidth;
      const cp2 = el('clipPath', { id: pid }, layers.defs);
      el('polygon', { points: pts(pop.map(([u, v]) => [pl.x + (pl.flip ? im.naturalWidth - u : u) * k, pl.y + v * k])) }, cp2);
      const halo = el('g', {}, layers.pop);
      el('polygon', { points: pts(pop.map(([u, v]) => [pl.x + (pl.flip ? im.naturalWidth - u : u) * k, pl.y + v * k])), fill: '#fff', stroke: '#fff', 'stroke-width': 14, 'stroke-linejoin': 'round' }, halo);
      drawImage(p.img, pl, el('g', { 'clip-path': `url(#${pid})` }, layers.pop));
    }
    if (p.fadeTop) { // feather the top edge of the art into the panel background
      const mid = 'm' + (uid++), gid = 'g' + (uid++);
      const lg = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, layers.defs);
      el('stop', { offset: 0, 'stop-color': '#000' }, lg);
      el('stop', { offset: p.fadeTop, 'stop-color': '#fff' }, lg);
      const m = el('mask', { id: mid, maskContentUnits: 'objectBoundingBox' }, layers.defs);
      el('rect', { x: 0, y: 0, width: 1, height: 1, fill: `url(#${gid})` }, m);
      ig.setAttribute('mask', `url(#${mid})`);
    }
  }
  if (p.burst) speedBurst(p.burst.under ? g.insertBefore(el('g'), g.children[1]) : g, b, p.burst);
  if (p.vignette) {
    const gid = 'v' + (uid++);
    const rg = el('radialGradient', { id: gid, cx: .5, cy: .5, r: .62 }, layers.defs);
    el('stop', { offset: .7, 'stop-color': '#fff', 'stop-opacity': 0 }, rg);
    el('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 1 }, rg);
    el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: `url(#${gid})` }, g);
  }
  if (p.border !== false) {
    const sw = p.stroke || 5;
    const attrs = { fill: 'none', stroke: '#000', 'stroke-width': sw, 'stroke-linejoin': 'miter' };
    if (p.shape === 'ellipse') el('ellipse', { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2, ...attrs }, layers.borders);
    else if (p.shape === 'round') el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: p.radius || 60, ...attrs }, layers.borders);
    else if (p.edges) { // draw only selected edges (for bleeds)
      for (let i = 0; i < poly.length; i++) if (p.edges[i]) {
        const a = poly[i], c = poly[(i + 1) % poly.length];
        el('line', { x1: a[0], y1: a[1], x2: c[0], y2: c[1], ...attrs, 'stroke-linecap': 'square' }, layers.borders);
      }
    } else el('polygon', { points: pts(poly), ...attrs }, layers.borders);
  }
}

// Radiating speed lines from a focal point, drawn as thin black wedges.
function speedBurst(parent, b, o) {
  const r = rng(o.seed || 7), [cx, cy] = o.center, n = o.count || 180, inner = o.inner || 200;
  const R = Math.hypot(b.w, b.h) * 1.2;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.03, wdt = (0.002 + r() * 0.006);
    const ri = inner * (0.8 + r() * 0.9);
    const p0 = [cx + Math.cos(a) * ri, cy + Math.sin(a) * ri];
    const p1 = [cx + Math.cos(a - wdt) * R, cy + Math.sin(a - wdt) * R];
    const p2 = [cx + Math.cos(a + wdt) * R, cy + Math.sin(a + wdt) * R];
    d += `M${p0}L${p1}L${p2}Z`;
  }
  const g = el('g', o.clip ? { 'clip-path': o.clip } : {}, parent);
  el('path', { d, fill: '#000', opacity: o.opacity || 1 }, g);
}

// ---------- Lettering ----------
function wrap(text, size, font, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (line && textW(t.replace(/\*/g, ''), size, font) > maxW) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function textBlock(parent, lines, cx, cy, size, o = {}) {
  const lh = size * (o.lh || 1.18), top = cy - (lines.length - 1) * lh / 2;
  const t = el('text', { x: cx, y: top, 'font-size': size, 'font-family': o.font || FONT.talkB, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: o.fill || '#000', 'letter-spacing': o.ls || 0 }, parent);
  if (o.halo) { t.setAttribute('stroke', o.halo); t.setAttribute('stroke-width', o.haloW || 8); t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke-linejoin', 'round'); }
  lines.forEach((ln, i) => {
    const ts = el('tspan', { x: cx, dy: i ? lh : 0 }, t);
    // *word* -> bold italic emphasis
    ln.split(/(\*[^*]+\*)/).forEach(part => {
      if (!part) return;
      const em = part.startsWith('*');
      const s = el('tspan', em ? { 'font-family': o.emFont || FONT.talkI } : {}, ts);
      s.textContent = em ? part.slice(1, -1) : part;
    });
  });
  return t;
}

function ellipsePath(cx, cy, rx, ry, wob = 0, seed = 1, n = 64) {
  const r = rng(seed); let d = '';
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, k = 1 + (wob ? (Math.sin(a * 9 + seed) * 0.5 + (r() - .5)) * wob : 0);
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rx * k).toFixed(1) + ',' + (cy + Math.sin(a) * ry * k).toFixed(1);
  }
  return d + 'Z';
}
function burstPath(cx, cy, rx, ry, seed = 3, n = 22) {
  const r = rng(seed); let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = i / (n * 2) * Math.PI * 2, out = i % 2 === 0;
    const k = out ? 1.28 + r() * 0.22 : 0.98 + r() * 0.04;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rx * k).toFixed(1) + ',' + (cy + Math.sin(a) * ry * k).toFixed(1);
  }
  return d + 'Z';
}
function tailPath(cx, cy, rx, ry, tx, ty, width = 34, bend = 0.25) {
  const a = Math.atan2((ty - cy) / ry, (tx - cx) / rx);
  const da = width / Math.max(rx, ry);
  const p1 = [cx + Math.cos(a - da) * rx * 0.92, cy + Math.sin(a - da) * ry * 0.92];
  const p2 = [cx + Math.cos(a + da) * rx * 0.92, cy + Math.sin(a + da) * ry * 0.92];
  const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
  const nx = -(ty - my), ny = tx - mx;
  const c = [mx + (tx - mx) * .5 + nx * bend, my + (ty - my) * .5 + ny * bend];
  return `M${p1}Q${c} ${tx},${ty}Q${c} ${p2}Z`;
}

const QA = { balloons: [] };
function balloon(layer, b) {
  const type = b.type || 'speech';
  const mew = b.who === 'm'; // Mewtex speaks in its own lettering (mixed case -> small caps)
  const size = (b.size || (type === 'small' || type === 'wobble' ? 30 : 36)) * (mew ? 1.12 : 1);
  const font = mew ? FONT.mew : FONT.talkB;
  const text = b.upper === false || mew ? b.text : b.text.toUpperCase();
  const tOpts = mew ? { font, emFont: font } : {};
  const lines = wrap(text, size, font, b.w || 300);
  const tw = Math.max(...lines.map(l => textW(l.replace(/\*/g, ''), size, font)));
  const th = lines.length * size * 1.18;
  const g = el('g', {}, layer);
  if (type === 'thought') { QA.balloons.push({ b, rx: tw / 2, ry: th / 2, tails: [] }); textBlock(g, lines, b.x, b.y, size, { halo: '#fff', haloW: 10, ...tOpts }); return; }
  if (type === 'caption' || type === 'captionDark') {
    const pw = tw + 36, ph = th + 26, x = b.x - pw / 2, y = b.y - ph / 2;
    QA.balloons.push({ b, rx: pw / 2, ry: ph / 2, tails: [], box: true });
    el('rect', { x, y, width: pw, height: ph, fill: type === 'caption' ? '#fff' : '#000', stroke: '#000', 'stroke-width': 4 }, g);
    textBlock(g, lines, b.x, b.y, size, { fill: type === 'caption' ? '#000' : '#fff', ...tOpts });
    return;
  }
  const pad = b.pad || 16;
  let rx = tw / 2 * 1.36 + pad, ry = th / 2 * 1.36 + pad;
  if (b.rx) rx = b.rx; if (b.ry) ry = b.ry;
  const sw = type === 'wobble' ? 2.5 : type === 'shout' ? 5 : 4;
  let body;
  if (type === 'shout') body = burstPath(b.x, b.y, rx, ry, b.seed || 5, b.spikes || 20);
  else body = ellipsePath(b.x, b.y, rx, ry, type === 'wobble' ? 0.025 : 0, b.seed || 2);
  const tails = (b.tail ? [b.tail] : []).concat(b.tails || []);
  QA.balloons.push({ b, rx, ry, tails });
  const shapes = [body, ...tails.map(t => tailPath(b.x, b.y, rx, ry, t[0], t[1], t[2] || (type === 'shout' ? 40 : 30), t[3] ?? 0.22))];
  const strokeAttrs = { fill: '#000', stroke: '#000', 'stroke-width': sw * 2, 'stroke-linejoin': 'round' };
  for (const d of shapes) el('path', { d, ...strokeAttrs }, g);
  for (const d of shapes) el('path', { d, fill: '#fff' }, g);
  textBlock(g, lines, b.x, b.y + (b.dy || 0), size, tOpts);
}

// Hand-lettered SFX: letters placed along a quadratic curve with growing sizes and jitter.
function sfx(layer, s) {
  const font = s.font === 'brush' ? FONT.brush : FONT.bang;
  const letters = [...s.text];
  const s0 = s.size || 120, s1 = s.size2 || s0;
  const sizes = letters.map((_, i) => s0 + (s1 - s0) * (letters.length > 1 ? i / (letters.length - 1) : 0));
  const adv = letters.map((c, i) => textW(c, sizes[i], font) * (s.track || 1));
  const total = adv.reduce((a, b) => a + b, 0);
  const [x0, y0] = s.from || [s.x - total / 2, s.y];
  const [x1, y1] = s.to || [s.x + total / 2, s.y];
  const [cxq, cyq] = s.ctrl || [(x0 + x1) / 2, (y0 + y1) / 2];
  const N = 200, samp = [];
  let L = 0, prev = [x0, y0];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const p = [u * u * x0 + 2 * u * t * cxq + t * t * x1, u * u * y0 + 2 * u * t * cyq + t * t * y1];
    L += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; samp.push([L, p]);
  }
  const scale = L / total, r = rng(s.seed || 11);
  const g = el('g', s.rotate ? { transform: `rotate(${s.rotate} ${(x0 + x1) / 2} ${(y0 + y1) / 2})` } : {}, layer);
  const outer = s.outline ?? Math.max(8, s0 * 0.11);
  const style = s.style || 'black';
  const draws = [];
  let acc = 0;
  letters.forEach((c, i) => {
    const mid = acc + adv[i] * scale / 2; acc += adv[i] * scale;
    let j = samp.findIndex(q => q[0] >= mid); if (j < 1) j = 1;
    const [, p] = samp[j], [, q] = samp[j - 1];
    const ang = Math.atan2(p[1] - q[1], p[0] - q[0]) * 180 / Math.PI + (r() - .5) * (s.jitter ?? 10);
    const dy = (r() - .5) * (s.bounce || 0);
    draws.push({ c, x: p[0], y: p[1] + dy, ang, size: sizes[i] });
  });
  const passes = style === 'white'
    ? [{ stroke: '#fff', sw: outer * 2 + 10 }, { stroke: '#000', sw: outer * 2 }, { fill: '#fff' }]
    : style === 'outline' ? [{ stroke: '#fff', sw: outer * 2 + 8 }, { stroke: '#000', sw: outer }, { fill: '#fff' }]
    : [{ stroke: '#fff', sw: outer * 2 }, { fill: '#000' }];
  for (const pass of passes) for (const d of draws) {
    const t = el('text', { x: d.x, y: d.y, 'font-size': d.size, 'font-family': font, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      transform: `rotate(${d.ang} ${d.x} ${d.y})${s.skew ? ` skewX(${s.skew})` : ''}`, fill: pass.fill || pass.stroke }, g);
    if (pass.stroke) { t.setAttribute('stroke', pass.stroke); t.setAttribute('stroke-width', pass.sw); t.setAttribute('stroke-linejoin', 'round'); }
    t.textContent = d.c;
  }
}

function label(layer, o) { // small in-world text (signs, labels)
  if (o.clip) layer = el('g', { 'clip-path': REG[o.clip].clip }, layer);
  const g = el('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.rot || 0})${o.skew ? ` skewX(${o.skew})` : ''}` }, layer);
  const lines = o.text.split('\n');
  textBlock(g, lines, 0, 0, o.size || 24, { font: o.font ? FONT[o.font] : FONT.talkB, fill: o.fill || '#000', halo: o.halo, haloW: o.haloW, ls: o.ls, lh: o.lh });
}

async function build() {
  const spec = window.PAGE;
  await document.fonts.ready;
  for (const f of ['Talk', 'TalkB', 'TalkI', 'Bang', 'Brush', 'Mew']) await document.fonts.load(`40px ${f}`);
  const srcs = new Set();
  const CH = new URLSearchParams(location.search).get('ch') || '';
  for (const p of spec.panels) if (p.img) { p.img = CH + p.img; srcs.add(p.img); }
  await Promise.all([...srcs].map(loadImg));
  const host = document.getElementById('page');
  host.style.width = W + 'px'; host.style.height = H + 'px';
  const svg = el('svg', { xmlns: NS, width: W, height: H, viewBox: `0 0 ${W} ${H}` }, host);
  const layers = {};
  for (const k of ['defs', 'art', 'borders', 'pop', 'under', 'balloons', 'sfx', 'top']) layers[k] = el(k === 'defs' ? 'defs' : 'g', {}, svg);
  svg.insertBefore(el('rect', { width: W, height: H, fill: '#fff' }), layers.art);
  el('feColorMatrix', { type: 'saturate', values: 0 }, el('filter', { id: 'bw', 'color-interpolation-filters': 'sRGB' }, layers.defs));
  for (const p of spec.panels) panel(svg, layers, p);
  for (const d of spec.draw || []) d(layers, { el, speedBurst, ellipsePath });
  const ov = spec.overlay ? spec.overlay(P) : {};
  // links: [[i, j], ...] joins balloons i and j (same speaker) with a connector band drawn under them
  for (const [i, j] of ov.links || []) {
    const A = ov.balloons[i], B = ov.balloons[j], wdt = 26;
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), nx = -dy / L * wdt / 2, ny = dx / L * wdt / 2;
    el('polygon', { points: pts([[A.x + nx, A.y + ny], [B.x + nx, B.y + ny], [B.x - nx, B.y - ny], [A.x - nx, A.y - ny]]),
      fill: '#fff', stroke: '#000', 'stroke-width': 8, 'stroke-linejoin': 'round' }, layers.under);
  }
  for (const l of ov.labels || []) label(l.layer ? layers[l.layer] : layers.under, l);
  for (const b of ov.balloons || []) balloon(layers.balloons, b);
  for (const s of ov.sfx || []) sfx(s.layer ? layers[s.layer] : layers.sfx, s);
  for (const d of ov.draw || []) d(layers, { el, speedBurst, ellipsePath, REG });
  qaCheck(ov.avoid || []);
  if (spec.folio) label(layers.top, { x: spec.folio[0], y: spec.folio[1], text: String(spec.number), size: 26, font: 'talk' });
  document.body.dataset.ready = '1';
}
window.addEventListener('load', () => build().catch(e => { document.body.dataset.error = String(e); console.error(e); }));

// ---------- Automated lettering QA ----------
// Page specs declare keep-out zones in overlay(): avoid: [{ name, box: [x0, y0, x1, y1], mouth?: [x, y] }].
// Balloons may name their speaker (`by: '<name>'`). Problems are logged as "QA: ..." and collected
// in document.body.dataset.qa; render.mjs prints them and fails with QA_STRICT=1.
function qaCheck(avoid) {
  avoid = avoid.map(z => { // clamp keep-out boxes to their panel (`in: '<panel id>'`)
    if (!z.in || !REG[z.in]) return z;
    const r = REG[z.in].b, [x0, y0, x1, y1] = z.box;
    return { ...z, box: [Math.max(x0, r.x), Math.max(y0, r.y), Math.min(x1, r.x + r.w), Math.min(y1, r.y + r.h)] };
  });
  const out = [], label = q => `"${q.b.text.slice(0, 28)}"`;
  const inBox = ([x, y], [x0, y0, x1, y1], pad = 0) => x > x0 + pad && x < x1 - pad && y > y0 + pad && y < y1 - pad;
  const bodyPts = q => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2;
      for (const k of [0.25, 0.6, 0.95]) pts.push([q.b.x + Math.cos(a) * q.rx * k, q.b.y + Math.sin(a) * q.ry * k]);
    }
    return pts;
  };
  for (const q of QA.balloons) {
    const pts = bodyPts(q);
    const M = 30; // balloons keep a margin from the trim
    if (q.b.x - q.rx < M || q.b.y - q.ry < M || q.b.x + q.rx > W - M || q.b.y + q.ry > H - M) out.push(`${label(q)} is within ${M}px of the page edge`);
    for (const z of avoid) if (pts.some(p => inBox(p, z.box, 2))) out.push(`${label(q)} balloon covers ${z.name}`);
    for (const t of q.tails) {
      const [tx, ty] = t, a = Math.atan2((ty - q.b.y) / q.ry, (tx - q.b.x) / q.rx);
      const bx = q.b.x + Math.cos(a) * q.rx, by = q.b.y + Math.sin(a) * q.ry;
      for (const z of avoid) {
        let hit = false;
        for (let i = 0; i <= 40; i++) { const f = i / 40; if (inBox([bx + (tx - bx) * f, by + (ty - by) * f], z.box, 3)) hit = true; }
        if (hit) out.push(`${label(q)} tail crosses ${z.name}`);
      }
      for (const o of QA.balloons) if (o !== q) { // a tail must not touch another balloon
        let hit = false;
        for (let i = 0; i <= 40; i++) { const f = i / 40, x = bx + (tx - bx) * f, y = by + (ty - by) * f;
          if (((x - o.b.x) / (o.rx + 12)) ** 2 + ((y - o.b.y) / (o.ry + 12)) ** 2 < 1) hit = true; }
        if (hit) out.push(`${label(q)} tail touches ${label(o)}`);
      }
      const sp = q.b.by && avoid.find(z => z.name === q.b.by);
      if (sp && sp.mouth) {
        const d = Math.hypot(tx - sp.mouth[0], ty - sp.mouth[1]);
        if (d > (q.b.near || 260)) out.push(`${label(q)} tail ends ${Math.round(d)}px from ${sp.name}'s mouth`);
      }
    }
    if (q.tails.length && !q.b.by && !q.b.offPanel) out.push(`${label(q)} has a tail but no speaker (by:)`);
  }
  for (let i = 0; i < QA.balloons.length; i++) for (let j = i + 1; j < QA.balloons.length; j++) {
    const A = QA.balloons[i], B = QA.balloons[j];
    if (Math.abs(A.b.x - B.b.x) < (A.rx + B.rx) * 0.92 && Math.abs(A.b.y - B.b.y) < (A.ry + B.ry) * 0.92) out.push(`${label(A)} overlaps ${label(B)}`);
  }
  out.forEach(m => console.log('QA: ' + m));
  document.body.dataset.qa = JSON.stringify(out);
  document.body.dataset.qaGeom = JSON.stringify({ avoid, balloons: QA.balloons.map(q => ({ x: q.b.x, y: q.b.y, rx: q.rx, ry: q.ry, tails: q.tails, by: q.b.by })) });
}
