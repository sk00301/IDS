import { $, $$, el, calm, rest, num, pct, plain, trained, unseen, matches, press, shuffle, heat, load, results } from './ui.js';

const WHITE = '#f4f1f8', PALE = '#aaa2b8', ALARM = '#ff7565', LINE = '#3d3549', DEEP = '#2c2439', PANEL = '#1a1621';
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); };
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

// A canvas that redraws when its size changes, in CSS pixels.
function surface(canvas, draw, pad = 0) {
  const c = canvas.getContext('2d'), s = { c, w: 0, h: 0, draw: () => { if (!s.w) return; c.clearRect(-60, -60, s.w + 120, s.h + 120); draw(s); } };
  const ro = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    const p = r.width < 560 ? pad / 2 : pad;
    s.w = r.width - 2 * p; s.h = r.height - 2 * p; canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
    c.setTransform(d, 0, 0, d, p * d, p * d); s.resized?.(); s.draw();
  });
  ro.observe(canvas);
  return s;
}
// Runs step(0..1) over ms. Starting again with the same key replaces the earlier run.
const runs = {};
function animate(key, ms, step) {
  const id = runs[key] = {};
  if (calm) { step(1); return Promise.resolve(true); }
  return new Promise(done => {
    let t0; const tick = now => {
      if (runs[key] !== id) return done(false);
      t0 ??= now; const t = clamp((now - t0) / ms); step(t);
      t < 1 ? requestAnimationFrame(tick) : done(true);
    };
    requestAnimationFrame(tick);
  });
}
const onSeen = (node, fn, threshold = .45) => { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); fn(); } }, { threshold }); io.observe(node); };
const text = (c, s, x, y, { size = 15, weight = 500, color = PALE, align = 'left' } = {}) => {
  c.font = `${weight} ${size}px "Host Grotesk", Arial, sans-serif`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y);
};

/* ============ the data as dots ============ */
const N = 1415, EXTRA = 13, TOTAL = N + EXTRA;
const files = [['Mon', 265], ['Tue', 223], ['Wed', 346], ['Thu am', 85], ['Thu pm', 144], ['Fri am', 96], ['Fri scan', 143], ['Fri DDoS', 113]];
const classes = [['Benign', 1048, 2095057], ['DoS Hulk', 86, 172846], ['DDoS', 64, 128014], ['PortScan', 45, 90694], ['DoS GoldenEye', 5, 10286],
  ['FTP-Patator', 3, 5931], ['DoS slowloris', 3, 5385], ['DoS Slowhttptest', 3, 5228], ['SSH-Patator', 2, 3219], ['Bot', 1, 1948]];
const balanced = ['Benign', 'DoS Hulk', 'DDoS', 'PortScan', 'DoS GoldenEye', 'FTP-Patator', 'DoS slowloris', 'DoS Slowhttptest', 'Other Attacks'];

// Who each dot is. A fixed shuffle keeps every class spread through the merged table.
const order = (() => { let s = 7; const a = [...Array(N).keys()]; for (let i = N; i > 1;) { s = (s * 16807) % 2147483647; const j = s % i--; [a[i], a[j]] = [a[j], a[i]]; } return a; })();
const dropped = order.slice(0, 155), kept = order.slice(155), byClass = [];
{ let at = 0; for (const [, n] of classes) byClass.push(kept.slice(at, at += n)); }
const squads = (() => {                            // the 50 dots standing for each balanced class
  const spare = [...byClass[0]], own = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => k === 0 ? [] : [...byClass[k]]);
  return own.map((g, k) => { const want = k === 8 ? 32 : 50; g = g.slice(0, want); while (g.length < want) g.push(spare.pop()); return g; });
})();

let scenes = [], scene = 0, from = null, progress = 1, scan = 1;
const dots = surface($('#dots'), drawDots, 32);
dots.resized = () => { scenes = layouts(dots.w, dots.h); from = null; progress = 1; };

function layouts(W, H) {
  const small = W < 560, top = small ? 50 : 62, bottom = H - (small ? 0 : 8), avail = bottom - top;
  const fs = small ? 13 : 16, out = [];
  const blank = () => ({ x: new Float32Array(TOTAL), y: new Float32Array(TOTAL), a: new Float32Array(TOTAL), s: 0, hot: new Uint8Array(TOTAL), labels: [] });
  const fit = ok => { let s = 16; while (s > 2.5 && !ok(s)) s -= .25; return s; };

  // 0: files as columns
  let S = blank(); const cw = W / 8, wide = s => Math.max(1, Math.floor(cw * .74 / s));
  S.s = fit(s => Math.ceil(346 / wide(s)) * s < avail - 24);
  let at = 0;
  files.forEach(([name, n], f) => {
    const k = wide(S.s), x0 = f * cw + (cw - k * S.s) / 2;
    for (let i = 0; i < n; i++) { const d = at++; S.x[d] = x0 + i % k * S.s; S.y[d] = bottom - 24 - S.s - Math.floor(i / k) * S.s; S.a[d] = 1; }
    const [a, b] = name.split(' ');
    S.labels.push([small && b ? b : name, f * cw + cw / 2, bottom, { size: small ? 11 : 14, align: 'center' }]);
  });
  S.labels.push(['2,830,743 flows in 8 files', 0, top - 18, { size: fs + 3, weight: 650, color: WHITE }]); out.push(S);

  // 1-4: one table, with a pile of dropped rows below it
  const pile = small ? 30 : 64, s1 = fit(s => Math.ceil(N / Math.floor(W / s)) * s < avail - pile), cols = Math.floor(W / s1);
  const table = (ids, gone, title) => {
    const S = blank(); S.s = s1;
    ids.forEach((d, i) => { S.x[d] = i % cols * s1; S.y[d] = top + Math.floor(i / cols) * s1; S.a[d] = 1; });
    gone.forEach((d, i) => { S.x[d] = i % cols * s1; S.y[d] = bottom - s1 - Math.floor(i / cols) * s1; S.a[d] = .42; });
    S.labels.push([title, 0, top - 18, { size: fs + 3, weight: 650, color: WHITE }]);
    if (gone.length) S.labels.push([gone.length > 1 ? '309,945 rows removed' : '2,867 rows removed', 0, bottom - Math.ceil(gone.length / cols) * s1 - 9, { size: fs - 1 }]);
    return S;
  };
  const all = [...Array(N).keys()], gone = new Set(dropped);
  out.push(table(all, [], '2,830,743 rows'));
  out.push(table(all.filter(d => d !== dropped[0]), [dropped[0]], '2,827,876 rows'));
  const clean = all.filter(d => !gone.has(d));
  out.push(table(clean, dropped, '2,520,798 rows'), table(clean, dropped, '2,520,798 rows, none removed'));

  // 5: by label
  S = blank(); const lw = small ? 108 : 160, room = W - lw - (small ? 50 : 66), rowsOf = (n, s) => Math.ceil(n / Math.floor(room / s)), gap = small ? 3 : 9, line = small ? 14 : 19;
  S.s = fit(s => classes.reduce((h, [, n]) => h + Math.max(rowsOf(n, s) * s, line) + gap, 0) + line * 2 < avail);
  let y = top; const k5 = Math.floor(room / S.s);
  classes.forEach(([name, n, real], c) => {
    byClass[c].forEach((d, i) => { S.x[d] = lw + i % k5 * S.s; S.y[d] = y + Math.floor(i / k5) * S.s; S.a[d] = 1; S.hot[d] = c ? 1 : 0; });
    S.labels.push([name, 0, y + line * .75, { size: fs - 1, color: c ? ALARM : WHITE }]);
    if (c) S.labels.push([num(real), lw + Math.min(n, k5) * S.s + 8, y + line * .75, { size: fs - 2 }]);
    y += Math.max(rowsOf(n, S.s) * S.s, line) + gap;
  });
  S.labels.push([small ? 'Under one dot: 5 web and other attacks' : 'Under one dot: web brute force 1,470, XSS 652, infiltration 36, SQL injection 21, Heartbleed 11', 0, y + line * .9, { size: fs - 2 }]);
  S.labels.push(['2,095,057 benign, 425,741 attacks', 0, top - 18, { size: fs + 3, weight: 650, color: WHITE }]); out.push(S);

  // 6-8: the balanced set, split, then topped up
  const rowH = Math.min(avail / 9.4, 52), s6 = Math.min((W - lw) / 28, rowH * .39), split = 18;
  const board = mode => {
    const S = blank(); S.s = s6;
    squads.forEach((g, k) => {
      const y = top + k * rowH + (mode ? 12 : 0), mid = y + s6 + fs * .3, train = k === 8 ? 22 : 35;
      S.labels.push([balanced[k], 0, mid, { size: fs - 1, color: k ? ALARM : WHITE }]);
      g.forEach((d, i) => {
        const test = mode && i >= train, j = test ? i - train : i;   // two rows per class
        S.x[d] = lw + ((j >> 1) + (test ? split + 1.5 : 0)) * s6; S.y[d] = y + j % 2 * s6; S.a[d] = mode === 2 && test ? .35 : 1; S.hot[d] = k ? 1 : 0;
      });
      for (let i = 0; k === 8 && i < EXTRA; i++) { S.x[N + i] = lw + (22 + i >> 1) * s6; S.y[N + i] = y + i % 2 * s6; S.a[N + i] = mode === 2 ? 1 : 0; S.hot[N + i] = 1; }
    });
    S.labels.push([['43,219 flows in nine classes', '30,253 to train on, 12,966 to test', '31,500 to train on, 3,500 per class'][mode], 0, top - (mode ? 26 : 18), { size: fs + 3, weight: 650, color: WHITE }]);
    if (mode) S.labels.push(['train', lw, top + 2, { size: fs - 2 }], ['test', lw + (split + 1.5) * s6, top + 2, { size: fs - 2 }]);
    return S;
  };
  out.push(board(0), board(1), board(2));
  return out;
}

function drawDots({ c, w, h }) {
  const S = scenes[scene]; if (!S) return;
  const e = i => ease(clamp(progress * 1.5 - (i * 7919 % 100) / 200));
  for (let i = 0; i < TOTAL; i++) {
    const t = from ? e(i) : 1, A = from ?? S;
    const alpha = mix(A.a[i], S.a[i], t); if (alpha < .02) continue;
    // A dot that was invisible fades in at its destination instead of flying in.
    const still = A.a[i] < .02 || S.a[i] < .02, P = S.a[i] < .02 ? A : S;
    const x = still ? P.x[i] : mix(A.x[i], S.x[i], t), y = still ? P.y[i] : mix(A.y[i], S.y[i], t), s = mix(A.s, S.s, t), g = s * .8;
    c.globalAlpha = alpha; const hot = t > .5 ? S.hot[i] : A.hot[i];
    if (i >= N) { c.strokeStyle = ALARM; c.lineWidth = 1.5; disc(c, x + g / 2, y + g / 2, g / 2 - .75); c.stroke(); }
    else { c.fillStyle = hot ? ALARM : WHITE; disc(c, x + g / 2, y + g / 2, g / 2); c.fill(); }
  }
  c.globalAlpha = from ? clamp(progress * 2 - 1) : 1;
  for (const [s, x, y, o] of S.labels) text(c, s, x, y, o);
  c.globalAlpha = 1;
  if (scene === 4 && scan < 1) {                   // the outlier check sweeps the table
    const y = mix(40, h - 40, scan); c.fillStyle = '#ff9257'; c.fillRect(0, y, w, 2);
    c.fillStyle = 'rgba(255,146,87,.16)'; c.fillRect(0, Math.max(0, y - 70), w, 70);
  }
}
function goTo(n) {
  if (n === scene || !scenes.length) return;
  // Freeze where the dots are now, so a fast scroll never makes them jump.
  const S = scenes[scene], e = i => ease(clamp(progress * 1.5 - (i * 7919 % 100) / 200)), now = { ...S, x: S.x.slice(), y: S.y.slice(), a: S.a.slice() };
  if (from && progress < 1) for (let i = 0; i < TOTAL; i++) { const t = e(i); if (from.a[i] > .02 && S.a[i] > .02) { now.x[i] = mix(from.x[i], S.x[i], t); now.y[i] = mix(from.y[i], S.y[i], t); } now.a[i] = mix(from.a[i], S.a[i], t); }
  from = now; scene = n; progress = 0; scan = n === 4 ? 0 : 1;
  animate('dots', 1300, t => { progress = t; dots.draw(); }).then(ok => { if (ok && n === 4) animate('dots', 1600, t => { scan = t; dots.draw(); }); });
}
const articles = $$('.steps-col article');
function follow() {
  const line = innerHeight * (innerWidth <= 940 ? .72 : .5);
  let best = articles[0];
  for (const a of articles) if (a.getBoundingClientRect().top <= line) best = a;
  articles.forEach(a => a.classList.toggle('on', a === best));
  goTo(+best.dataset.scene);
}
addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow); follow();
document.fonts?.ready.then(() => dots.draw());

/* ============ columns ============ */
const out13 = ['Bwd PSH Flags', 'Fwd URG Flags', 'Bwd URG Flags', 'SYN Flag Count', 'RST Flag Count', 'CWE Flag Count', 'ECE Flag Count', 'Fwd Avg Bytes/Bulk', 'Fwd Avg Packets/Bulk', 'Fwd Avg Bulk Rate', 'Bwd Avg Bytes/Bulk', 'Bwd Avg Packets/Bulk', 'Bwd Avg Bulk Rate'];
const cut = on => { $('#cols').classList.toggle('cut', on); $('#cols-go').textContent = on ? 'Put them back' : 'Drop 13 columns'; };
$('#cols-go').onclick = () => cut(!$('#cols').classList.contains('cut'));

/* ============ training log ============ */
results().then(({ history }) => {
  let which = 'fnn', epoch = 30; const svg = $('#loss'), range = $('#epoch');
  const draw = () => {
    const h = history[which], w = svg.clientWidth, H = 300, L = 34, R = 70, T = 18, B = H - 26, top = which === 'fnn' ? 1.2 : 2.4;
    const x = e => L + (e - 1) / 29 * (w - L - R), y = v => B - v / top * (B - T), path = k => 'M' + h.slice(0, epoch).map((r, i) => `${x(i + 1)},${y(r[k])}`).join('L');
    const last = h[epoch - 1]; let ya = y(last[1]), yb = y(last[3]);
    if (Math.abs(ya - yb) < 18) { const m = Math.min((ya + yb) / 2, B - 12), up = ya <= yb ? -9 : 9; ya = m + up; yb = m - up; }
    svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
    svg.innerHTML = [0, 1, 2, 3].map(k => top / 4 * k).map(v => `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 5}">${+v.toFixed(1)}</text>`).join('')
      + [1, 10, 20, 30].map(e => `<text x="${x(e)}" y="${H - 6}" text-anchor="${e === 1 ? 'start' : 'middle'}">${e === 1 ? 'epoch 1' : e}</text>`).join('')
      + `<path class="tr" d="${path(1)}"/><path class="te" d="${path(3)}"/><circle cx="${x(epoch)}" cy="${y(last[1])}" r="5" fill="var(--ink)"/><circle cx="${x(epoch)}" cy="${y(last[3])}" r="5" fill="var(--hot)"/>`
      + `<text class="trt" x="${x(epoch) + 10}" y="${ya + 5}">training</text><text class="tet" x="${x(epoch) + 10}" y="${yb + 5}">test</text>`;
    $('#epoch-n').textContent = `Epoch ${epoch}`;
    $('#epoch-said').textContent = `${pct(last[2])} of test flows named correctly`;
    range.value = epoch;
  };
  const play = () => animate('train', which === 'fnn' ? 4200 : 4200, t => { epoch = 1 + Math.round(t * 29); draw(); });
  const stop = () => { runs.train = null; };
  range.oninput = () => { stop(); epoch = +range.value; draw(); };
  $('#train-play').onclick = play;
  const tabs = $$('[data-hist]'); tabs.forEach(b => b.onclick = () => { which = b.dataset.hist; press(tabs, b); play(); });
  new ResizeObserver(draw).observe(svg); onSeen(svg, play);
});

/* ============ earlier runs ============ */
$('#runs').append(...[['On the full data, all 15 traffic types, 756,240 test flows'],
  ['Feedforward, small', '128, 64 and 32 neurons', '96.6%'], ['Feedforward, double', '256, 128 and 64 neurons', '97.5%'], ['LSTM', 'two layers of 128 units', '97.3%'],
  ['1D CNN', '194 and 388 filters, the best of several sizes', '99.0%'], ['PCA and random forest', '25 components hold 95% of the variance', '99.8%'], ['Random forest', 'all 78 measurements, 100 trees', '99.9%'],
  ['On the balanced data, nine classes, 12,966 test flows'],
  ['LSTM', 'two layers of 128 units, running in this site', '98.4%'], ['Feedforward', '1,024, 512 and 256 neurons, running in this site', '99.1%'], ['1D CNN', '196 and 390 filters', '99.2%'],
].map(([a, b, c]) => b ? el('div', {}, el('b', { textContent: a }), el('span', { textContent: b }), el('em', { textContent: c })) : el('h3', { textContent: a })));

/* ============ everything that needs the model ============ */
load().then(({ det, flows }) => {
  const F = det.features, of = l => flows.filter(f => f.label === l);

  // All 78 columns, with the dropped ones slotted back near their relatives.
  const names = [...F]; [['Fwd PSH Flags', out13.slice(0, 3)], ['FIN Flag Count', out13.slice(3, 5)], ['URG Flag Count', out13.slice(5, 7)], ['Fwd Header Length.1', out13.slice(7)]]
    .forEach(([after, add]) => names.splice(names.indexOf(after) + 1, 0, ...add));
  $('#cols').append(...names.map(n => el('span', { textContent: n, className: out13.includes(n) ? 'out' : '' })));
  onSeen($('#cols'), () => setTimeout(() => cut(true), calm ? 0 : 700), .2);

  /* ---- scaling ---- */
  const rows = [['Flow Duration', 'microseconds'], ['Destination Port', 'port number'], ['Fwd Packet Length Max', 'bytes'], ['Total Fwd Packets', 'packets']].map(([n, unit]) => ({ n, unit, i: F.indexOf(n) }));
  const sample = flows.filter((f, i) => f.label === 'BENIGN' ? i % 5 === 0 : i % 2 === 0); let scaled = 0;
  const plot = surface($('#scale-plot'), ({ c, w, h }) => {
    const L = 24, R = w - 24, rh = (h - 60) / 4, t = ease(scaled);
    const raw = v => L + v / 1.2e8 * (R - L), std = z => L + (clamp(z, -2, 5) + 2) / 7 * (R - L);
    rows.forEach((r, k) => {
      const y = 46 + k * rh + rh * .42;
      text(c, r.n, L, y - rh * .28, { color: WHITE, weight: 650, size: 16 });
      c.strokeStyle = LINE; c.lineWidth = 1.5; c.beginPath(); c.moveTo(L, y + 10); c.lineTo(R, y + 10); c.stroke();
      c.globalAlpha = 1 - t; text(c, `average ${num(det.mean[r.i])} ${r.unit}`, R, y - rh * .28, { align: 'right', size: 14 });
      c.globalAlpha = t; text(c, w < 480 ? 'average 0' : 'average 0, spread 1', R, y - rh * .28, { align: 'right', size: 14 });
      sample.forEach((f, j) => {
        const v = f.raw[r.i], x = mix(raw(v), std((v - det.mean[r.i]) / det.std[r.i]), t);
        c.globalAlpha = .55; c.fillStyle = f.label === 'BENIGN' ? WHITE : ALARM; disc(c, x, y + j * 37 % 22, 3); c.fill();
      });
      c.globalAlpha = 1;
    });
    c.globalAlpha = 1 - t; text(c, '0', L, h - 12, { size: 14 }); text(c, '120 million', R, h - 12, { size: 14, align: 'right' });
    c.globalAlpha = t; [-2, 0, 2, 4].forEach(z => text(c, z, std(z), h - 12, { size: 14, align: 'center' })); c.globalAlpha = 1;
    text(c, 'benign', L, 24, { size: 14 }); text(c, 'attacks', L + 60, 24, { size: 14, color: ALARM, weight: 650 });
  });
  plot.draw();
  const scaleTo = on => { const a = scaled; $('#scale-go').textContent = on ? 'Back to raw values' : 'Standardise'; animate('scale', 1400, t => { scaled = mix(a, on, t); plot.draw(); }); };
  let on = 0; $('#scale-go').onclick = () => scaleTo(on = 1 - on);

  /* ---- SMOTE ---- */
  const pick = $('#smote-class'); pick.append(...['SSH-Patator', 'FTP-Patator', 'DoS slowloris', 'DoS GoldenEye', 'PortScan'].map(l => el('option', { textContent: l })));
  let S, ghost = null;
  // Leave off the few flows furthest from the middle, which would squash the plot.
  const typical = X => {
    const mid = X[0].map((_, j) => [...X].map(x => x[j]).sort((a, b) => a - b)[X.length >> 1]), far = x => x.reduce((q, v, j) => q + (v - mid[j]) ** 2, 0);
    return [...X].sort((a, b) => far(a) - far(b)).slice(0, Math.ceil(X.length * .8));
  };
  function setClass(label) {
    const X = typical(of(label).map(f => det.scale(f.raw))), n = X.length, mean = X[0].map((_, j) => X.reduce((s, x) => s + x[j], 0) / n), C = X.map(x => x.map((v, j) => v - mean[j]));
    const axes = [];
    for (let a = 0; a < 2; a++) {                   // first two principal components, by power iteration
      let v = Float64Array.from(mean, (_, j) => Math.sin(j * 3.7 + a + 1));
      for (let it = 0; it < 60; it++) {
        const s = C.map(x => x.reduce((q, xi, j) => q + xi * v[j], 0)), u = Float64Array.from(v, (_, j) => C.reduce((q, x, i) => q + x[j] * s[i], 0));
        for (const b of axes) { const d = u.reduce((q, ui, j) => q + ui * b[j], 0); u.forEach((ui, j) => { u[j] = ui - d * b[j]; }); }
        const len = Math.hypot(...u) || 1; v = u.map(q => q / len);
      }
      axes.push(v);
    }
    const flat = x => axes.map(b => b.reduce((q, bj, j) => q + (x[j] - mean[j]) * bj, 0)), P = X.map(flat);
    const lo = [0, 1].map(k => Math.min(...P.map(p => p[k]))), hi = [0, 1].map(k => Math.max(...P.map(p => p[k])));
    const near = X.map((x, i) => X.map((y, j) => [j, x.reduce((q, v, k) => q + (v - y[k]) ** 2, 0)]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 5).map(q => q[0]));
    S = { label, X, P, flat, lo, hi, near, made: [], good: 0 }; ghost = null; runs.smote = null;
    $('#smote-said').textContent = `Starting from ${n} typical ${label} flows.`; sm.draw();
  }
  const sm = surface($('#smote-plot'), ({ c, w, h }) => {
    if (!S) return;
    const at = p => [0, 1].map(k => { const len = k ? h : w, f = (p[k] - S.lo[k]) / (S.hi[k] - S.lo[k] || 1); return k ? h - 50 - f * (len - 110) : 40 + f * (len - 80); });
    const square = (p, r, fill) => { const [x, y] = at(p); if (fill) { c.fillStyle = fill; disc(c, x, y, r); c.fill(); } else { c.strokeStyle = ALARM; c.lineWidth = 2; disc(c, x, y, r); c.stroke(); } };
    if (ghost) for (const j of S.near[ghost.i]) {
      const [a, b] = [at(S.P[ghost.i]), at(S.P[j])]; c.strokeStyle = j === ghost.j ? '#ffe9bd' : '#6d6280'; c.lineWidth = j === ghost.j ? 3 : 1.5; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
    }
    S.P.forEach((p, i) => { c.globalAlpha = .9; square(p, 6, ghost?.i === i ? '#ffe9bd' : WHITE); }); c.globalAlpha = 1;
    S.made.forEach(m => square(m, 5)); if (ghost) square(ghost.p, 7);
    text(c, 'real flow', 34, 28, { size: 14 }); c.fillStyle = WHITE; disc(c, 22, 23, 6); c.fill();
    text(c, 'invented flow', 136, 28, { size: 14, color: ALARM, weight: 650 }); c.strokeStyle = ALARM; c.lineWidth = 2; disc(c, 122, 23, 5.5); c.stroke();
  });
  const invent = () => {
    const i = Math.random() * S.X.length | 0, j = S.near[i][Math.random() * 5 | 0], t = Math.random(), x = S.X[i].map((v, k) => mix(v, S.X[j][k], t));
    const raw = Array.from(x, (z, k) => z * det.std[k] + det.mean[k]); S.good += matches(S.label, det.classify(raw).label);
    return { i, j, t, p: S.flat(x) };
  };
  const tell = () => { const n = S.made.length + (ghost ? 1 : 0); $('#smote-said').textContent = `${n} invented ${n === 1 ? 'flow' : 'flows'}. The feedforward network calls ${S.good} of them ${S.label === 'SSH-Patator' ? '“Other Attacks”, its name for SSH-Patator' : S.label}.`; };
  const settle = () => { if (ghost) S.made.push(ghost.end); ghost = null; };
  function addOne() {                              // the newest flow keeps its lines until the next one
    settle(); const m = invent();
    ghost = { i: m.i, j: m.j, end: m.p, p: S.P[m.i] }; tell();
    const mine = ghost;
    animate('smote', 1100, t => { mine.p = S.P[m.i].map((v, k) => mix(v, m.p[k], ease(clamp(t * 1.6 - .6)))); sm.draw(); });
  }
  $('#smote-one').onclick = addOne;
  $('#smote-many').onclick = () => { settle(); runs.smote = null; for (let k = 0; k < 50; k++) S.made.push(invent().p); tell(); sm.draw(); };
  $('#smote-clear').onclick = () => setClass(pick.value);
  pick.onchange = () => setClass(pick.value);
  setClass('SSH-Patator'); onSeen($('#smote-plot'), addOne);

  /* ---- inside the network ---- */
  let T = null, flowT = 1;
  const top = (a, k) => Array.from(a, (v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, k).map(q => q[1]);
  const net = surface($('#net'), ({ c, w, h }) => {
    if (!T) return;
    const tall = w < 760, along = tall ? h : w;
    const grids = tall ? [[65, 1], [64, 16], [64, 8], [64, 4]] : [[5, 13], [32, 32], [16, 32], [8, 32]];
    const cell = tall ? w / 65 : Math.min((h - 60) / 32, w / 105), titles = ['65 inputs', '1,024', '512', '256'];
    const room = grids.reduce((q, g) => q + (tall ? g[1] : g[0]) * cell, 0), tail = tall ? 208 : 215, gap = (along - room - tail - (tall ? 24 : 0)) / 4;
    let pos = tall ? 24 : 0; const box = grids.map(([gx, gy]) => {
      const s = gx === 5 ? cell * 1.9 : cell, b = tall ? { x: 0, y: pos, s, gx } : { x: pos, y: (h - gy * s) / 2 + 12, s, gx, gy }; pos += (tall ? gy : gx) * s + gap - (gx === 5 ? 0 : 0); return b;
    });
    const p9 = tall ? { x: 0, y: h - tail + 8 } : { x: w - tail, y: h / 2 + 12 - 9 * 17 };
    const at = (L, i) => L < 4 ? [box[L].x + (i % box[L].gx + .5) * box[L].s, box[L].y + (Math.floor(i / box[L].gx) + .5) * box[L].s] : tall ? [w * (i + .5) / 9, p9.y - 4] : [p9.x - 8, p9.y + i * 34 + 12];
    T.links.forEach((ls, L) => {                   // strongest links first, revealed layer by layer
      const t = clamp(flowT * 5 - L - .55); if (!t) return;
      for (const [i, j, v] of ls) { const [x0, y0] = at(L, i), [x1, y1] = at(L + 1, j); c.globalAlpha = .18 + .6 * v; c.strokeStyle = '#ff9257'; c.lineWidth = .8 + v; c.beginPath(); c.moveTo(x0, y0); c.lineTo(mix(x0, x1, t), mix(y0, y1, t)); c.stroke(); }
    });
    T.acts.slice(0, 4).forEach((a, L) => {
      { const b = box[L]; c.globalAlpha = 1; c.fillStyle = PANEL; c.fillRect(b.x, b.y - (tall ? 19 : 0), b.gx * b.s, Math.ceil(a.length / b.gx) * b.s + (tall ? 19 : 0)); } // links end at the layer's edge
      const t = clamp(flowT * 5 - L), b = box[L], max = L ? T.max[L] : 3; c.globalAlpha = 1;
      if (!tall) text(c, titles[L], b.x, b.y - 10, { size: 14, weight: 600 });
      else text(c, L ? `${titles[L]} neurons` : titles[0], 0, b.y - 7, { size: 13 });
      a.forEach((v, i) => {
        const x = b.x + i % b.gx * b.s, y = b.y + Math.floor(i / b.gx) * b.s, q = Math.sqrt(clamp(Math.abs(v) / max)) * t;
        c.fillStyle = `rgb(${heat(q).map(Math.round)})`; c.beginPath(); c.roundRect(x, y, b.s * .84, b.s * .84, b.s * .22); c.fill();
      });
    });
    const t = clamp(flowT * 5 - 4), win = T.top;
    det.classes.forEach((l, i) => {
      const y = p9.y + (tall ? i * 20 + 14 : i * 34), hot = i === win && t > .6, color = hot ? (i ? ALARM : WHITE) : PALE; c.globalAlpha = 1;
      if (tall) { text(c, plain(l), 0, y + 9, { size: 13, color, weight: hot ? 700 : 500 }); c.fillStyle = DEEP; c.fillRect(130, y, w - 130, 6); c.fillStyle = i ? ALARM : WHITE; c.fillRect(130, y, (w - 130) * T.acts[4][i] * t, 6); }
      else { text(c, plain(l), p9.x, y + 11, { size: 15, color, weight: hot ? 700 : 500 }); c.fillStyle = DEEP; c.fillRect(p9.x, y + 17, tail, 4); c.fillStyle = i ? ALARM : WHITE; c.fillRect(p9.x, y + 17, tail * T.acts[4][i] * t, 4); }
    });
  }, 34);
  const turn = {};
  function send(label, button) {
    press($$('#inside-pick button'), button);
    const pool = of(label), f = pool[(turn[label] = (turn[label] ?? -1) + 1) % pool.length], acts = det.trace(f.raw), v = det.classify(f.raw);
    const links = [0, 1, 2, 3].map(L => {
      const to = L === 3 ? [v.top] : top(acts[L + 1], 14), from = top(acts[L].map(Math.abs), 22), all = [];
      for (const i of from) for (const j of to) all.push([i, j, acts[L][i] * det.weight(L, i, j)]);
      const best = all.sort((a, b) => b[2] - a[2]).slice(0, 26).filter(q => q[2] > 0), m = best[0]?.[2] || 1;
      return best.map(([i, j, q]) => [i, j, q / m]);
    });
    T = { acts, links, top: v.top, max: acts.map(a => a.reduce((m, q) => Math.max(m, q), 0)) };
    const live = acts.slice(1, 4).reduce((n, a) => n + a.filter(q => q > 0).length, 0);
    $('#inside-said').textContent = `A ${label === 'BENIGN' ? 'benign' : label} flow. ${num(live)} of 1,792 hidden neurons fired, and the network answered ${plain(v.label).replace('Benign', 'benign')} with ${pct(v.probs[v.top])} confidence.${matches(f.label, v.label) ? '' : ' That’s wrong.'}`;
    animate('net', 3000, t => { flowT = t; net.draw(); });
  }
  const kinds = ['BENIGN', 'DDoS', 'PortScan', 'FTP-Patator', 'DoS slowloris', 'Bot'];
  $('#inside-pick').append(...kinds.map(l => { const b = el('button', { type: 'button', textContent: plain(l) }); b.setAttribute('aria-pressed', 'false'); b.onclick = () => send(l, b); return b; }));
  onSeen($('#net'), () => send('DDoS', $$('#inside-pick button')[1]), .3);

  /* ---- confusion matrix ---- */
  const grid = $('#cm'), truth = ['BENIGN', ...trained, ...unseen], colsCm = ['BENIGN', ...trained.slice(0, 7), 'Other Attacks'], cells = {};
  const brief = { 'DoS GoldenEye': 'GoldenEye', 'DoS Hulk': 'Hulk', 'DoS Slowhttptest': 'Slowhttptest', 'DoS slowloris': 'slowloris', 'Web Attack - Brute Force': 'Web brute force', 'Web Attack - XSS': 'Web XSS', 'Web Attack - Sql Injection': 'Web SQL injection' }, short = l => brief[l] ?? plain(l);
  grid.append(el('span'), ...colsCm.map(l => el('span', { className: 'h', textContent: short(l) })));
  let count = {}, chosen = null, cmNet = 'fnn';
  const read = () => {
    if (!chosen) return; const [t, p] = chosen, n = count[t]?.[p] ?? 0, all = of(t).length;
    $('#cm-said').textContent = `${n} of ${all} ${short(t).replace('Benign', 'benign')} flows were called ${short(p).replace('Benign', 'benign')}. ${matches(t, p) ? 'That’s the right answer.' : p === 'BENIGN' ? 'These slipped through.' : t === 'BENIGN' ? 'These would be false alarms.' : 'Flagged, but with the wrong name.'}`;
  };
  for (const t of truth) {
    if (t === 'Bot') grid.append(el('span', { className: 'gap', textContent: 'Never in its training set' }));
    grid.append(el('span', { textContent: short(t) }));
    for (const p of colsCm) { const b = el('button', { type: 'button' }); b.setAttribute('aria-label', `${short(t)} called ${short(p)}`); b.onclick = () => { chosen = [t, p]; press($$('#cm button'), b); read(); }; (cells[t] ??= {})[p] = b; grid.append(b); }
  }
  const shade = t => { const all = of(t).length; for (const p of colsCm) { const n = count[t]?.[p] ?? 0, b = cells[t][p], good = matches(t, p), q = n ? Math.round(22 + 78 * Math.sqrt(n / all)) : 0; b.textContent = n || ''; b.style.background = n ? `color-mix(in srgb,var(${good ? '--ink' : '--hot'}) ${q}%,var(--wash))` : ''; b.style.color = q > 62 ? 'var(--bg)' : ''; } };
  let cmRun = 0;
  async function matrix() {
    const id = ++cmRun; count = {}; truth.forEach(shade);
    const list = shuffle(flows);
    for (let i = 0; i < list.length; i++) {
      const f = list[i], p = det.classify(f.raw, cmNet).label; (count[f.label] ??= {})[p] = (count[f.label][p] ?? 0) + 1;
      if (i % 9 === 8 || i === list.length - 1) { if (!calm || i === list.length - 1) truth.forEach(shade); await (calm ? rest() : new Promise(requestAnimationFrame)); if (id !== cmRun) return; }
    }
    read();
  }
  const tabs = $$('[data-cm]'); tabs.forEach(b => b.onclick = () => { cmNet = b.dataset.cm; press(tabs, b); matrix(); });
  $('#cm-again').onclick = matrix; onSeen(grid, matrix, .25);
}).catch(e => { console.error(e); $('#smote-said').textContent = $('#inside-said').textContent = $('#cm-said').textContent = 'The model files didn’t load. Reload the page to try again.'; });
