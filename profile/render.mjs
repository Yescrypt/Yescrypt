// Draws every card (dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = p => root + p;
const cfg = JSON.parse(await readFile(at('profile/config.json'), 'utf8'));
const real = existsSync(at('profile/data/github.json'))
  ? JSON.parse(await readFile(at('profile/data/github.json'), 'utf8')) : null;

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const r2 = n => Math.round(n * 100) / 100;
function rng(seed) {
  let a = createHash('sha1').update(seed).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- sample data (used only until fetch.mjs has run) ---------- */
function sampleData() {
  const rand = rng('sample');
  const days = [];
  for (let i = 0; i < 371; i++) {
    const date = new Date(Date.UTC(2025, 0, 5 + i)).toISOString().slice(0, 10);
    const count = rand() < 0.45 ? 0 : 1 + Math.floor(rand() ** 2 * 12);
    days.push({ date, count, level: count ? Math.min(4, Math.ceil(count / 3)) : 0 });
  }
  return {
    commits: 420, pullRequests: 36, issues: 12, stars: 25, repos: 30,
    totalContributions: days.reduce((n, d) => n + d.count, 0), days,
    languages: { Python: 52, Go: 24, JavaScript: 12, Shell: 7, HTML: 5 },
  };
}
const data = real ?? sampleData();

/* ---------- font ---------- */
const fontFiles = {};
for (const w of [400, 700]) fontFiles[w] = await readFile(at(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff`));

/* ---------- card ---------- */
// Every animation shares one loop length per card. An element's own delay shifts
// its place in the loop, so the build ripples. Base styles are the finished card.
const kf = (name, from, to, inPct, extra = '') =>
  `@keyframes ${name}{0%{${from}}${inPct}%{${to}}90%{${to}}95%,100%{${from}}}${extra}`;

async function card({ w, h, loop = 12, title, sample = false }, draw) {
  const c = cfg.colors;
  const used = { 400: new Set(), 700: new Set() };
  const text = (x, y, str, { size = 20, fill = c.text, weight = 400, anchor = 'start', cls = '', delay } = {}) => {
    for (const ch of String(str)) used[weight].add(ch);
    return `<text x="${r2(x)}" y="${r2(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${anim(cls, delay)}>${esc(str)}</text>`;
  };
  const anim = (cls, delay) => (cls ? ` class="${cls}"` : '') + (delay === undefined ? '' : ` style="animation-delay:${r2(delay)}s"`);
  const rect = (x, y, s, fill, { sh = s, rx = Math.min(s, sh) * 0.2, cls = '', delay, extra = '' } = {}) =>
    `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(s)}" height="${r2(sh)}" rx="${r2(rx)}" fill="${fill}"${anim(cls, delay)}${extra}/>`;

  const { body, css = '' } = await draw({ c, sq: c.squares, text, rect, anim });
  const badge = sample ? text(w - 18, 24, 'Sample data', { size: 13, fill: c.muted, anchor: 'end' }) : '';

  let faces = '';
  for (const weight of [400, 700]) {
    if (!used[weight].size) continue;
    const font = await subsetFont(fontFiles[weight], [...used[weight]].join(''), { targetFormat: 'woff2' });
    faces += `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2')}`;
  }
  const loopRule = (cls, name, timing = 'ease-out') => `.${cls}{animation:${name} ${loop}s ${timing} infinite both}`;
  const base = faces +
    `text{font-family:'JBM',monospace;white-space:pre}` +
    `.pop,.flip,.drop,.fade,.grow{transform-box:fill-box;transform-origin:center}` +
    kf('pop', 'opacity:0;transform:scale(0)', 'opacity:1;transform:scale(1)', 4) + loopRule('pop', 'pop') +
    kf('flip', 'opacity:0;transform:scaleX(0)', 'opacity:1;transform:scaleX(1)', 5) + loopRule('flip', 'flip') +
    kf('drop', 'opacity:0;transform:translateY(-60px)', 'opacity:1;transform:translateY(0)', 5) + loopRule('drop', 'drop') +
    kf('fade', 'opacity:0', 'opacity:1', 5) + loopRule('fade', 'fade') +
    `.grow{transform-origin:left}` + kf('grow', 'transform:scaleX(0)', 'transform:scaleX(1)', 6) + loopRule('grow', 'grow');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${base}${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
${body}
${badge}
</svg>
`;
}

/* ---------- icons ---------- */
const bySlug = new Map(Object.values(simpleIcons).filter(i => i?.slug).map(i => [i.slug, i]));
const lineIcons = {
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/>',
  linkedin: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18"/>',
  nmap: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l7-7"/>',
  generic: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
};
function icon(slug, x, y, size, color) {
  const i = bySlug.get(slug);
  const t = `transform="translate(${r2(x)} ${r2(y)}) scale(${r2(size / 24)})"`;
  return i
    ? `<path ${t} fill="${color}" d="${i.path}"/>`
    : `<g ${t} fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${lineIcons[slug] ?? lineIcons.generic}</g>`;
}

/* ---------- photo -> 40x40 cells ---------- */
async function photoCells() {
  const file = [cfg.photo && at(cfg.photo), at('profile/data/avatar')].find(p => p && existsSync(p));
  const N = 40;
  if (!file) { // placeholder silhouette
    const cells = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const head = ((x - 19.5) / 9) ** 2 + ((y - 15) / 11) ** 2 <= 1;
      const body = y > 26 && ((x - 19.5) / 17) ** 2 + ((y - 41) / 14) ** 2 <= 1;
      cells.push(head || body ? Math.max(0, Math.min(1, 0.85 - (x + y) / 110)) : null);
    }
    return { cells, placeholder: true };
  }
  const img = sharp(await sharp(file).rotate().ensureAlpha().png().toBuffer());
  const { width, height } = await img.metadata();
  const side = Math.round(Math.min(width, height) * cfg.crop.size);
  const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  const px = await img
    .extract({ left: clamp(width * cfg.crop.x - side / 2, width - side), top: clamp(height * cfg.crop.y - side / 2, height - side), width: side, height: side })
    .resize(N, N).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgb = i => [0, 1, 2].map(k => px.data[i * px.info.channels + k]);

  // Background: flood fill from the top and side edges over colours close to the top corners.
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < cfg.backgroundTolerance;
  const refs = [rgb(0), rgb(N - 1)];
  const bg = new Set();
  const queue = [];
  for (let i = 0; i < N; i++) queue.push(i, i * N, i * N + N - 1);
  // A photo with the background already cut out needs no guessing.
  const alpha = i => px.data[i * px.info.channels + 3];
  const cutOut = Array.from({ length: N * N }, (_, i) => alpha(i)).some(a => a < 128);
  if (cutOut) {
    queue.length = 0;
    for (let i = 0; i < N * N; i++) if (alpha(i) < 128) bg.add(i);
  }
  while (queue.length) {
    const i = queue.pop();
    if (bg.has(i) || !refs.some(r => near(r, rgb(i)))) continue;
    bg.add(i);
    const x = i % N, y = (i / N) | 0;
    if (x > 0) queue.push(i - 1);
    if (x < N - 1) queue.push(i + 1);
    if (y > 0) queue.push(i - N);
    if (y < N - 1) queue.push(i + N);
  }
  const lum = Array.from({ length: N * N }, (_, i) => { const [r, g, b] = rgb(i); return 0.2126 * r + 0.7152 * g + 0.0722 * b; });
  const fg = lum.filter((_, i) => !bg.has(i)).sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.02)] ?? 0, hi = fg[Math.floor(fg.length * 0.98)] ?? 255;
  return { cells: lum.map((v, i) => bg.has(i) ? null : Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)))), placeholder: false };
}

const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
// Seven accent shades, weakest (closest to the card) to strongest.
const shades = sq => [sq[1], mix(sq[1], sq[2], 0.5), sq[2], mix(sq[2], sq[3], 0.5), sq[3], mix(sq[3], sq[4], 0.5), sq[4]];

/* ---------- 5x7 pixel font ---------- */
const GLYPHS = Object.fromEntries(Object.entries({
  A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f',
  F: '1f10101e101010', G: '0e11101713110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c',
  K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11111915131111', O: '0e11111111110e',
  P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404',
  U: '1111111111110e', V: '11111111110a04', W: '1111111515150a', X: '11110a040a1111', Y: '11110a04040404',
  Z: '1f01020408101f', 0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e',
  4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e',
  9: '0e11110f01020c', '-': '0000001f000000', ' ': '00000000000000',
}).map(([k, hex]) => [k, hex.match(/../g).map(b => parseInt(b, 16))]));

/* ---------- cards ---------- */
const photo = await photoCells();

const header = () => card({ w: 1280, h: 420, loop: 13, title: `${cfg.name} — ${cfg.role}, ${cfg.location}` }, ({ c, sq, text, rect }) => {
  const sh = shades(sq);
  let body = '';
  // Photo squares rain down and pile up: bottom rows land first, with a little scatter.
  const scatter = rng('fall');
  photo.cells.forEach((v, i) => {
    const x = i % 40, y = (i / 40) | 0;
    const level = v === null ? null : Math.round(v * 6);
    body += rect(30 + x * 9, 30 + y * 9, 7.6, sq[0]);
    if (level !== null) body += rect(30 + x * 9, 30 + y * 9, 7.6, sh[level], { cls: 'fall', delay: (39 - y) * 0.075 + scatter() * 0.7 });
  });
  body = body.replace(/<rect[^>]*class="fall"[^>]*\/>/g, '') + (body.match(/<rect[^>]*class="fall"[^>]*\/>/g) ?? []).join('');
  if (photo.placeholder) body += text(210, 408, 'Sample photo', { size: 12, fill: c.muted, anchor: 'middle' });

  const name = [...cfg.name.toUpperCase()].slice(0, 8);
  const COLS = 49, ROWS = 11, CELL = 16, gx = 440, gy = 56;
  const off = Math.floor((COLS - (name.length * 6 - 1)) / 2);
  const lit = new Set();
  name.forEach((ch, n) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((bits, row) => {
    for (let col = 0; col < 5; col++) if (bits & (16 >> col)) lit.add(`${off + n * 6 + col},${row + 2}`);
  }));
  const rand = rng(cfg.name);
  let noise = '', letters = '', clip = '';
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const px = gx + x * CELL, py = gy + y * CELL;
    body += rect(px, py, 13, sq[0]);
    const lv = Math.floor(rand() * 4);
    if (lv) noise += rect(px, py, 13, sq[lv], { cls: 'noise', delay: x * 0.02 });
    if (lit.has(`${x},${y}`)) {
      letters += rect(px, py, 13, sq[3], { cls: 'pop', delay: 1.2 + x * 0.045 });
      clip += rect(px, py, 13, '#000');
    }
  }
  const gridW = COLS * CELL;
  body += noise + letters +
    `<defs><clipPath id="n">${clip}</clipPath><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `<g clip-path="url(#n)"><rect class="sweep" x="${gx - 200}" y="${gy}" width="160" height="${ROWS * CELL}" fill="url(#g)"/></g>`;
  body += text(gx + gridW / 2, 298, cfg.role, { size: 28, weight: 700, anchor: 'middle', cls: 'fade', delay: 3 });
  body += text(gx + gridW / 2, 340, cfg.location, { size: 20, fill: c.muted, anchor: 'middle', cls: 'fade', delay: 3.3 });
  const css = `@keyframes noise{0%,8%{opacity:1}22%,92%{opacity:0}100%{opacity:1}}.noise{opacity:0;animation:noise 13s linear infinite both}` +
    `@keyframes sweep{0%,36%{transform:translateX(0);opacity:1}55%{transform:translateX(${gridW + 240}px);opacity:1}56%,100%{transform:translateX(${gridW + 240}px);opacity:0}}.sweep{opacity:0;animation:sweep 13s ease-in-out infinite both}`;
  const fall = `@keyframes fall{0%{opacity:0;transform:translateY(-440px);animation-timing-function:cubic-bezier(.45,0,1,1)}1%{opacity:1}9%{transform:translateY(0);animation-timing-function:ease-out}10%{transform:translateY(-5px);animation-timing-function:ease-in}11%,90%{opacity:1;transform:translateY(0)}95%{opacity:0;transform:translateY(0)}100%{opacity:0;transform:translateY(-440px)}}.fall{animation:fall 13s linear infinite both}`;
  return { body, css: css + fall };
});

const about = () => {
  const n = cfg.about.length, h = 110 + n * 56;
  return card({ w: 1280, h, loop: 12, title: 'About: ' + cfg.about.map(a => `${a.message} (${a.date})`).join('; ') }, ({ c, sq, text, rect }) => {
    let body = text(40, 52, '$ git log --graph', { size: 22, weight: 700 });
    const y = i => 100 + i * 56;
    body += `<path class="line" d="M52 ${y(0)}V${y(n - 1)}" stroke="${sq[2]}" stroke-width="4" fill="none" stroke-dasharray="${y(n - 1) - y(0)}"/>`;
    cfg.about.forEach((a, i) => {
      const delay = 0.5 + i * 0.65;
      const hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7);
      body += rect(43, y(i) - 9, 18, sq[i === 0 ? 4 : 3], { cls: 'pop', delay });
      body += text(84, y(i) + 7, hash, { fill: sq[4], cls: 'fade', delay });
      let x = 190;
      if (i === 0) { body += text(x, y(i) + 7, '(HEAD -> main)', { weight: 700, fill: sq[4], cls: 'fade', delay }); x += 15 * 12; }
      body += text(x, y(i) + 7, a.message, { cls: 'fade', delay });
      body += text(1240, y(i) + 7, a.date, { fill: c.muted, anchor: 'end', cls: 'fade', delay });
    });
    const len = y(n - 1) - y(0);
    return { body, css: kf('line', `stroke-dashoffset:${len}`, 'stroke-dashoffset:0', Math.round((n * 0.65) / 12 * 100)) + '.line{animation:line 12s linear .5s infinite both}' };
  });
};

const stack = () => {
  const items = cfg.stack.slice(0, 16), rows = Math.ceil(items.length / 8), h = 40 + rows * 150;
  return card({ w: 1280, h, loop: 11, title: 'Stack: ' + items.map(i => i.name).join(', ') }, ({ c, sq, text, rect }) => {
    let body = '';
    items.forEach((it, i) => {
      const x = 33 + (i % 8) * 153, y = 30 + Math.floor(i / 8) * 150, delay = i * 0.14;
      body += `<g class="flip" style="animation-delay:${r2(delay)}s">` + rect(x, y, 140, sq[0], { rx: 16 }) +
        icon(it.icon, x + 44, y + 28, 52, sq[4]) +
        text(x + 70, y + 118, it.name, { size: 16, anchor: 'middle' }) + '</g>';
    });
    return { body };
  });
};

const stats = () => card({ w: 630, h: 360, loop: 11, sample: !real, title: `GitHub stats: ${data.commits} commits in the last year, ${data.pullRequests} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos` }, ({ c, sq, text, rect }) => {
  const cols = [['commits', data.commits], ['PRs', data.pullRequests], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const max = Math.max(1, ...cols.map(x => x[1]));
  let body = text(28, 44, 'Stats', { size: 22, weight: 700 }) + text(100, 44, 'log scale · commits: 1 yr', { size: 13, fill: c.muted });
  cols.forEach(([label, v], i) => {
    const x = 50 + i * 112;
    const blocks = v > 0 ? Math.max(1, Math.round(Math.log10(v + 1) / Math.log10(max + 1) * 12)) : 0;
    body += rect(x, 309, 82, sq[0], { sh: 6, rx: 3 });
    for (let b = 0; b < blocks; b++) body += rect(x + 11, 288 - b * 18, 60, sq[Math.min(4, 2 + Math.floor(b / 4))], { sh: 16, rx: 3, cls: 'drop', delay: i * 0.25 + b * 0.09 });
    body += text(x + 41, 280 - blocks * 18 + 6, v.toLocaleString('en-US'), { size: 22, weight: 700, anchor: 'middle', cls: 'fade', delay: i * 0.25 + blocks * 0.09 });
    body += text(x + 41, 340, label, { size: 15, fill: c.muted, anchor: 'middle' });
  });
  return { body };
});

function languageShares() {
  const entries = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((n, e) => n + e[1], 0);
  if (!total) return [];
  const top = entries.slice(0, 5);
  const rest = total - top.reduce((n, e) => n + e[1], 0);
  if (rest > 0) top.push(['Other', rest]);
  // Largest remainder, so the squares always add up to 100.
  const out = top.map(([name, size]) => ({ name, exact: size / total * 100 }));
  out.forEach(o => o.n = Math.floor(o.exact));
  [...out].sort((a, b) => (b.exact - b.n) - (a.exact - a.n)).slice(0, 100 - out.reduce((s, o) => s + o.n, 0)).forEach(o => o.n++);
  return out;
}

const languages = () => {
  const list = languageShares();
  return card({ w: 630, h: 360, loop: 12, sample: !real, title: 'Languages: ' + list.map(l => `${l.name} ${l.n}%`).join(', ') }, ({ c, sq, text, rect }) => {
    const palette = [sq[4], sq[3], sq[2], sq[1], c.muted, c.text];
    const cells = list.flatMap((l, i) => Array(l.n).fill(palette[i]));
    let body = text(28, 44, 'Languages', { size: 22, weight: 700 });
    for (let i = 0; i < 100; i++) {
      const x = 28 + (i % 10) * 28, y = 66 + Math.floor(i / 10) * 27;
      body += rect(x, y, 23, sq[0]);
      if (cells[i]) body += rect(x, y, 23, cells[i], { cls: 'pop', delay: i * 0.035 });
    }
    list.forEach((l, i) => {
      const y = 92 + i * 42;
      body += rect(340, y - 15, 18, palette[i]) + text(370, y, l.name, { size: 18 }) +
        text(600, y, l.exact < 1 ? '<1%' : `${l.n}%`, { size: 18, fill: c.muted, anchor: 'end' });
    });
    if (!list.length) body += text(340, 92, 'No language data', { fill: c.muted });
    return { body };
  });
};

function streaks(days) {
  let best = { len: 0, end: -1 }, run = 0;
  days.forEach((d, i) => { run = d.count ? run + 1 : 0; if (run > best.len) best = { len: run, end: i }; });
  // A day with nothing yet today does not break the current streak.
  let end = days.length - 1;
  if (end >= 0 && !days[end].count) end--;
  let start = end;
  while (start >= 0 && days[start].count) start--;
  const range = (a, b) => ({ len: b - a + 1, from: days[a], to: days[b], a, b });
  return { longest: best.len ? range(best.end - best.len + 1, best.end) : null, current: end > start ? range(start + 1, end) : null };
}
const day = d => new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const span = s => !s ? 'no active days' : s.len === 1 ? day(s.from) : `${day(s.from).replace(/, \d{4}$/, '')} – ${day(s.to)}`;

const streak = () => {
  const { longest, current } = streaks(data.days);
  return card({ w: 1280, h: 330, loop: 14, sample: !real, title: `${data.totalContributions} contributions in the last year; current streak ${current?.len ?? 0} days; longest streak ${longest?.len ?? 0} days` }, ({ c, sq, text, rect }) => {
    let body = text(32, 50, 'Contributions, last 12 months', { size: 22, weight: 700 });
    const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
    const step = Math.min(.02, 2 / (longest?.len || 1) / 10);
    let marks = '';
    data.days.forEach((d, i) => {
      const k = i + first, col = Math.floor(k / 7), x = 32 + col * 17, y = 100 + (k % 7) * 17;
      body += rect(x, y, 14, sq[d.level], { cls: 'pop', delay: col * 0.035 });
      if (longest && i >= longest.a && i <= longest.b) marks += rect(x + 1, y + 1, 12, 'none', { cls: 'mark', delay: 2.6 + (i - longest.a) * Math.max(step, Math.min(.18, 4 / longest.len)), extra: ` stroke="${c.text}" stroke-width="2.5"` });
    });
    body += marks + text(32, 270, 'outlined squares = longest streak', { size: 14, fill: c.muted });
    [['total contributions', data.totalContributions.toLocaleString('en-US'), 'last 12 months'],
     ['current streak', `${current?.len ?? 0} d`, current ? span(current) : 'no active streak'],
     ['longest streak', `${longest?.len ?? 0} d`, span(longest)]].forEach(([label, value, sub], i) => {
      const y = 62 + i * 90;
      body += text(968, y, label, { size: 14, fill: c.muted }) +
        text(968, y + 36, value, { size: 34, weight: 700, cls: 'fade', delay: 1 + i * 0.3 }) +
        text(968, y + 58, sub, { size: 14, fill: c.muted });
    });
    return { body, css: kf('mark', 'opacity:0;transform:scale(1.8)', 'opacity:1;transform:scale(1)', 2) + '.mark{transform-box:fill-box;transform-origin:center;animation:mark 14s ease-out infinite both}' };
  });
};

const whoami = () => {
  const lines = wrap(cfg.bio, 104);
  const top = 92 + lines.length * 30 + 24;
  const h = top + Math.ceil(cfg.focus.length / 2) * 74;
  return card({ w: 1280, h, loop: 14, title: cfg.bio }, ({ c, sq, text, rect }) => {
    let body = text(40, 52, '$ whoami', { size: 22, weight: 700 });
    lines.forEach((l, i) => body += text(40, 98 + i * 30, l, { size: 19, cls: 'fade', delay: 0.3 + i * 0.25 }));
    cfg.focus.forEach((f, i) => {
      const x = 40 + (i % 2) * 610, y = top + Math.floor(i / 2) * 74, delay = 1.2 + i * 0.2;
      body += rect(x, y, 16, sq[2 + (i % 3)], { cls: 'pop', delay }) +
        text(x + 30, y + 14, f.title, { size: 18, weight: 700, cls: 'fade', delay }) +
        text(x + 30, y + 40, f.text, { size: 14, fill: c.muted, cls: 'fade', delay });
    });
    return { body };
  });
};

const toolbox = () => {
  // Lay the chips out first, because the card height depends on how they wrap.
  const chips = [], labels = [];
  let y = 82;
  for (const { group, items } of cfg.toolbox) {
    let x = 270;
    labels.push({ group, y });
    for (const name of items) {
      const width = name.length * 8.4 + 24;
      if (x + width > 1244) { x = 270; y += 40; }
      chips.push({ name, x, y, width });
      x += width + 9;
    }
    y += 50;
  }
  return card({ w: 1280, h: y + 8, loop: 14, title: 'Toolbox. ' + cfg.toolbox.map(g => `${g.group}: ${g.items.join(', ')}`).join('; ') }, ({ c, sq, text, rect }) => {
    let body = text(40, 52, '$ ls ~/toolbox', { size: 22, weight: 700 });
    labels.forEach((l, i) => body += rect(40, l.y + 9, 14, sq[2 + (i % 3)]) + text(64, l.y + 21, l.group, { size: 15, weight: 700 }));
    chips.forEach((t, i) => body += `<g class="pop" style="animation-delay:${r2(i * 0.04)}s">` +
      rect(t.x, t.y, t.width, sq[0], { sh: 32, rx: 7, extra: ` stroke="${c.border}"` }) +
      text(t.x + t.width / 2, t.y + 21, t.name, { size: 14, anchor: 'middle' }) + '</g>');
    return { body };
  });
};

const projectsTitle = () => card({ w: 1280, h: 90, title: 'Projects' }, ({ sq, text, rect }) => {
  let body = text(40, 55, '$ ls ~/projects', { size: 24, weight: 700 });
  for (let i = 0; i < 24; i++) body += rect(780 + i * 19, 37, 15, sq[1 + Math.floor(i / 6)], { cls: 'pop', delay: i * 0.07 });
  return { body };
});

function wrap(str, max) {
  const lines = [''];
  for (const word of str.split(/\s+/)) {
    const last = lines.at(-1);
    if ((last + ' ' + word).trim().length > max && last) lines.push(word); else lines[lines.length - 1] = (last + ' ' + word).trim();
  }
  if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].slice(0, max - 1) + '…'; }
  return lines;
}
const project = p => card({ w: 630, h: 250, loop: 11, title: `${p.name}: ${p.description} (${p.language})` }, ({ c, sq, text, rect }) => {
  let body = text(28, 52, p.name, { size: 28, weight: 700, cls: 'fade', delay: 0.2 });
  for (let i = 0; i < 9; i++) body += rect(548 + (i % 3) * 19, 26 + Math.floor(i / 3) * 19, 15, sq[1 + ((i * 7 + p.name.length) % 4)], { cls: 'pop', delay: i * 0.09 });
  wrap(p.description, 52).forEach((line, i) => body += text(28, 100 + i * 28, line, { size: 18, fill: c.muted, cls: 'fade', delay: 0.6 + i * 0.2 }));
  body += rect(28, 204, 16, sq[p.language === 'Python' ? 3 : 4], { cls: 'pop', delay: 1.2 }) + text(52, 218, p.language, { size: 16 });
  let x = 602;
  [...p.tags].reverse().forEach((tag, i) => {
    const width = tag.length * 8.4 + 22;
    x -= width;
    body += `<g class="pop" style="animation-delay:${r2(1.4 + i * 0.15)}s">` + rect(x, 196, width, sq[0], { sh: 30, rx: 7 }) + text(x + width / 2, 216, tag, { size: 14, anchor: 'middle' }) + '</g>';
    x -= 10;
  });
  return { body };
});

const link = (l, i) => card({ w: 302, h: 88, loop: 10, title: l.label }, ({ sq, text, rect }) => ({
  body: rect(18, 18, 52, sq[0], { rx: 10, cls: 'pop', delay: i * 0.2 }) + icon(l.icon, 30, 30, 28, sq[4]) +
    text(90, 52, l.label, { size: 22, weight: 700, cls: 'fade', delay: 0.3 + i * 0.2 }) +
    [0, 1, 2].map(k => rect(268, 24 + k * 15, 10, sq[2 + k], { cls: 'pop', delay: 0.6 + i * 0.2 + k * 0.15 })).join(''),
}));

const footer = () => card({ w: 1280, h: 170, loop: 12, title: 'git push origin main: Everything up-to-date' }, ({ c, sq, text, rect }) => {
  let body = text(40, 50, '$ git push origin main', { size: 22, weight: 700 });
  for (let i = 0; i < 60; i++) {
    body += rect(40 + i * 20, 72, 16, sq[0]) + rect(40 + i * 20, 72, 16, sq[1 + Math.min(3, Math.floor(i / 15))], { cls: 'pop', delay: 0.4 + i * 0.07 });
  }
  body += text(40, 134, 'Everything up-to-date', { size: 20, fill: c.muted, cls: 'fade', delay: 4.8 });
  return { body };
});

/* ---------- write ---------- */
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cards = {
  header, whoami, about, stack, toolbox, stats, languages, streak, 'projects-title': projectsTitle,
  ...Object.fromEntries(cfg.projects.map(p => [`project-${slug(p.name)}`, () => project(p)])),
  ...Object.fromEntries(cfg.links.map((l, i) => [`link-${slug(l.label)}`, () => link(l, i)])),
  footer,
};
await rm(at('profile/cards'), { recursive: true, force: true });
await mkdir(at('profile/cards'), { recursive: true });
const alts = {};
for (const [name, draw] of Object.entries(cards)) {
  const svg = await draw();
  alts[name] = svg.match(/<title>(.*?)<\/title>/s)[1];
  await writeFile(at(`profile/cards/${name}.svg`), svg);
}

const picture = (name, width, url) => {
  const pic = `<img src="profile/cards/${name}.svg" width="${width}" alt="${alts[name]}">`;
  return url ? `<a href="${esc(url)}">${pic}</a>` : pic;
};
const row = items => `<p align="center">\n  ${items.join('\n  ')}\n</p>`;
const projects = cfg.projects.map(p => picture(`project-${slug(p.name)}`, '49%', p.url));
const readme = [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->',
  ...['header', 'whoami', 'about', 'stack', 'toolbox'].map(n => row([picture(n, '100%')])),
  row([picture('stats', '49%'), picture('languages', '49%')]),
  row([picture('streak', '100%')]),
  row([picture('projects-title', '100%')]),
  ...Array.from({ length: Math.ceil(projects.length / 2) }, (_, i) => row(projects.slice(i * 2, i * 2 + 2))),
  row(cfg.links.map(l => picture(`link-${slug(l.label)}`, '23%', l.url))),
  row([picture('footer', '100%')]),
].join('\n\n') + '\n';
await writeFile(at('README.md'), readme);
console.log(`Rendered ${Object.keys(cards).length} cards${real ? '' : ' (sample data)'}${photo.placeholder ? ' (placeholder photo)' : ''}.`);
