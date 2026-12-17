import { parseFlows } from './model.js';
import { $, $$, el, calm, rest, num, pct, plain, trained, unseen, matches, press, shuffle, paint, load, results } from './ui.js';

const ROWS = 14, PORT = 50000;
let det, heldout = [], queue = [], at = 0, net = 'fnn', playing = !calm, onScreen = true, sel = null, timer, port = null;
const netName = () => net === 'fnn' ? 'feedforward network' : 'LSTM';

/* ---------- traffic ---------- */
const groups = [['port', 0], ['packet sizes', 6], ['timing', 16], ['headers', 31], ['flags', 40], ['idle', 57]];
const axis = el('div');
groups.forEach(([name, i]) => { const s = el('span', { textContent: name }); s.style.left = i / 65 * 100 + '%'; axis.append(s); });
$('#axis').append(axis);

function addRow(flow) {
  const v = det.classify(flow.raw, net), canvas = el('canvas', { width: 65, height: 1 });
  paint(canvas, det.scale(flow.raw));
  const row = el('button', { type: 'button', className: 'row' + (v.attack ? ' attack' : '') }, canvas, el('b', { textContent: plain(v.label) }));
  row.flow = flow;
  row.setAttribute('aria-pressed', 'false');
  row.onclick = () => { setPlaying(false); select(row); };
  $('#rows').prepend(row);
  while ($('#rows').children.length > ROWS) $('#rows').lastChild.remove();
  if (hover) probe();
  return row;
}
const next = () => queue[at++ % queue.length];

function setPlaying(on) {
  playing = on;
  $('#play').textContent = on ? 'Pause' : 'Play';
  clearInterval(timer);
  if (on) timer = setInterval(() => { if (onScreen && !document.hidden) select(addRow(next())); }, 1100);
}
$('#play').onclick = () => setPlaying(!playing);
new IntersectionObserver(e => { onScreen = e[0].isIntersecting; }).observe($('.console'));

// Point at any cell to read the measurement behind it.
let hover = null;
const beam = $('#beam');
function probe() {
  const row = document.elementFromPoint(hover.x, hover.y)?.closest?.('.row'), strip = row?.querySelector('canvas');
  const box = strip?.getBoundingClientRect(), i = box ? Math.floor((hover.x - box.left) / box.width * 65) : -1;
  if (i < 0 || i > 64) { beam.hidden = true; $('#probe').textContent = ''; return; }
  beam.hidden = false; beam.style.left = box.width * i / 65 + 'px'; beam.style.width = box.width / 65 + 'px';
  $('#probe').textContent = `${det.features[i]}: ${num(row.flow.raw[i])} (training average ${num(det.mean[i])})`;
}
$('#rows').addEventListener('pointermove', e => { if (det && e.pointerType === 'mouse') { hover = { x: e.clientX, y: e.clientY }; probe(); } });
$('#rows').addEventListener('pointerleave', () => { hover = null; beam.hidden = true; $('#probe').textContent = ''; });

/* ---------- inspector ---------- */
function select(row) {
  for (const r of $('#rows').children) r.setAttribute('aria-pressed', r === row);
  const raw = [...row.flow.raw], first = det.classify(raw, net);
  const why = det.explain(raw, net, first.top).filter(w => w.i !== 0).slice(0, 4);
  why.unshift({ i: 0, name: 'Destination Port', drop: 0 });
  sel = { row, raw, why, first };
  drawInspector();
}

function drawInspector() {
  const { row, raw, why, first } = sel, box = $('#inspect');
  const title = el('h2'), sub = el('p', { className: 'sub' }), probs = el('div', { className: 'probs' });
  const inputs = why.map(w => {
    const f = el('input', { type: 'number', step: 'any', value: +raw[w.i].toPrecision(6), id: 'm' + w.i });
    f.oninput = () => { if (f.value !== '') { raw[w.i] = +f.value; setPlaying(false); update(); } };
    return f;
  });
  const most = Math.max(...why.map(w => w.drop), 1e-6);
  const rows = why.map((w, n) => {
    const bar = el('i'); bar.style.width = Math.max(w.drop, 0) / most * 100 + '%';
    return el('label', {}, w.name, w.i ? el('span', { className: 'meter' }, bar) : el('span'), inputs[n]);
  });
  const move = el('button', { type: 'button', className: 'go', textContent: 'Move it to port 50000' });
  const undo = el('button', { type: 'button', textContent: 'Undo changes' });
  move.onclick = () => { setPlaying(false); raw[0] = PORT; inputs[0].value = PORT; update(); };
  undo.onclick = () => { row.flow.raw.forEach((v, i) => { raw[i] = v; }); inputs.forEach((f, n) => { f.value = +raw[why[n].i].toPrecision(6); }); update(); };

  function update() {
    const v = det.classify(raw, net), changed = raw.some((x, i) => x !== row.flow.raw[i]), truth = row.flow.label;
    box.className = 'inspect' + (v.attack ? ' attack' : '');
    title.textContent = plain(v.label);
    const was = `It was ${plain(first.label)} as recorded.`;
    if (changed) sub.textContent = v.label === first.label ? 'Same verdict after your changes.'
      : first.attack && !v.attack ? `The attack got through. ${was}` : `Your changes altered the verdict. ${was}`;
    else if (truth == null) sub.textContent = 'This file has no labels to check the verdict against.';
    else if (matches(truth, v.label)) sub.textContent = truth === 'SSH-Patator'
      ? 'Correct. This is an SSH password attack, the only thing this class was trained on.' : 'Correct, according to the dataset’s label.';
    else sub.textContent = `Wrong. The dataset labels this ${plain(truth)}${unseen.includes(truth) ? ', which the network never trained on' : ''}.`;
    probs.replaceChildren(...v.probs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([p, i]) => {
      const bar = el('i'); bar.style.width = p * 100 + '%';
      return el('div', { className: i ? 'bad' : '' }, el('span', { textContent: plain(det.classes[i]) }), el('span', { className: 'meter' }, bar), el('span', { textContent: pct(p) }));
    }));
    inputs.forEach((f, n) => f.classList.toggle('changed', raw[why[n].i] !== row.flow.raw[why[n].i]));
    move.disabled = raw[0] === PORT; undo.disabled = !changed;
  }
  box.replaceChildren(title, sub, probs,
    el('h3', { textContent: 'Change the evidence' }),
    el('p', { className: 'hint', textContent: 'The port, then the four measurements this verdict leans on most. Edit any of them and the network runs again.' }),
    el('div', { className: 'why' }, ...rows), el('div', { className: 'evade' }, move, undo));
  update();
}

/* ---------- controls ---------- */
const netButtons = $$('[data-net]');
netButtons.forEach(b => b.onclick = () => {
  if (!det) return;
  net = b.dataset.net; press(netButtons, b);
  const flows = [...$('#rows').children].map(r => r.flow).reverse(), keep = sel.row.flow;
  $('#rows').replaceChildren();
  const rows = flows.map(addRow);
  select(rows.find(r => r.flow === keep) ?? rows.at(-1));
  scoreHeldout().then(sweep);
});
const csv = $('#csv');
csv.onchange = async () => {
  const file = csv.files[0]; csv.value = '';
  if (!file || !det) return;
  const status = $('#status');
  status.textContent = `Reading ${file.name}`;
  const { rows, missing, skipped, truncated } = parseFlows(await file.text(), det.features);
  if (missing.length) {
    status.textContent = `${file.name} is missing ${missing.length} of the 65 columns, starting with “${missing[0]}”. Export it from CICFlowMeter with CICIDS2017 column names.`;
    return;
  }
  if (!rows.length) { status.textContent = `${file.name} has no complete rows. Check for blank or infinite values.`; return; }
  let flagged = 0, done = 0;
  while (done < rows.length) {
    for (const end = Math.min(done + 400, rows.length); done < end; done++) flagged += det.classify(rows[done].raw, net).attack;
    status.textContent = `Classified ${done.toLocaleString('en')} of ${rows.length.toLocaleString('en')}`;
    await rest();
  }
  status.textContent = `${file.name}: ${flagged.toLocaleString('en')} of ${rows.length.toLocaleString('en')} flows flagged as attacks.`
    + (skipped ? ` Skipped ${skipped.toLocaleString('en')} incomplete rows.` : '') + (truncated ? ' Read the first 20,000 rows only.' : '');
  queue = rows; at = 0;
  $('#rows').replaceChildren();
  let last; for (let i = 0; i < Math.min(ROWS, rows.length); i++) last = addRow(next());
  select(last);
};

/* ---------- held-out check, computed here ---------- */
let run = 0;
async function scoreHeldout() {
  const id = ++run, by = {};
  for (let i = 0; i < heldout.length; i++) {
    const f = heldout[i], b = by[f.label] ??= { n: 0, hit: 0 };
    const raw = port != null && f.label !== 'BENIGN' ? [port, ...f.raw.slice(1)] : f.raw;
    b.n++; b.hit += det.classify(raw, net).attack;
    if (i % 60 === 59) { await rest(); if (id !== run) return; }
  }
  const sum = ls => ls.reduce((a, l) => ({ n: a.n + by[l].n, hit: a.hit + by[l].hit }), { n: 0, hit: 0 });
  const t = sum(trained), u = sum(unseen), b = by.BENIGN;
  $('#misses-text').textContent = port == null
    ? `Your browser just classified ${heldout.length} labelled flows with the ${netName()}. It flagged ${t.hit} of ${t.n} attacks of the kinds it trained on, and ${u.hit} of ${u.n} of the others. It also flagged ${b.hit} of ${b.n} benign flows by mistake.`
    : `With every attack aimed at port ${port}, the ${netName()} flags ${t.hit} of ${t.n} attacks it trained on. Nothing else about them changed.`;
  const line = (l, good) => {
    const bar = el('i'), { n, hit } = by[l]; bar.style.width = hit / n * 100 + '%';
    return el('div', { className: 'hit' + (good ? ' ok' : '') }, el('span', { textContent: l }), el('span', { className: 't' }, bar), el('span', { textContent: `${hit} of ${n}` }));
  };
  const box = $('#catch');
  if (box.children.length) {                       // update in place so the bars visibly move
    [...box.querySelectorAll('.hit')].forEach((r, i) => {
      const { n, hit } = by[[...trained, ...unseen][i]];
      r.querySelector('i').style.width = hit / n * 100 + '%'; r.lastChild.textContent = `${hit} of ${n}`;
    });
  } else box.append(el('h3', { textContent: 'Attacks it trained on: flows flagged' }), ...trained.map(l => line(l, true)),
    el('h3', { textContent: 'Attacks missing from its training set: flows flagged' }), ...unseen.map(l => line(l)));
}

/* ---------- the port slider ---------- */
const slider = $('#port'), chart = $('#sweep'), curves = {};
const stops = [0, 80, 1024, 4096, 8080, 12000, 16000, 20000, 24000, 28000, 32000, 36000, 40000, 44000, 48000, 52000, 56000, 60000, 65535];
let sweepId = 0;
async function sweep() {                          // share of trained attacks flagged at each port
  const id = ++sweepId, which = net, curve = curves[which] ??= [], flows = heldout.filter(f => trained.includes(f.label));
  drawSweep();
  for (let s = curve.length; s < stops.length; s++) {
    let hit = 0;
    for (let i = 0; i < flows.length; i++) {
      const raw = [...flows[i].raw]; raw[0] = stops[s]; hit += det.classify(raw, which).attack;
      if (i % 20 === 19) { await rest(); if (id !== sweepId) return; }
    }
    curve.push(hit / flows.length); drawSweep();
  }
}
function drawSweep() {
  const w = chart.clientWidth, h = 190, pad = 11, top = 14, base = h - 24, x = p => pad + p / 65535 * (w - 2 * pad), y = v => base - v * (base - top);
  const pts = (curves[net] ?? []).map((v, i) => [x(stops[i]), y(v)]);
  chart.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const now = port == null ? '' : `<line class="now" x1="${x(port)}" x2="${x(port)}" y1="${top}" y2="${base}"/>`;
  chart.innerHTML = [0, .5, 1].map(v => `<line class="grid" x1="${pad}" x2="${w - pad}" y1="${y(v)}" y2="${y(v)}"/><text x="${w - pad}" y="${y(v) - 5}" text-anchor="end">${v * 100}%</text>`).join('')
    + (pts.length > 1 ? `<path class="fill" d="M${pts[0][0]},${base}L${pts.map(p => p.join()).join('L')}L${pts.at(-1)[0]},${base}Z"/><path class="line" d="M${pts.map(p => p.join()).join('L')}"/>` : '')
    + [0, 20000, 40000, 60000].map(p => `<text x="${x(p)}" y="${h - 6}" text-anchor="${p ? 'middle' : 'start'}">${p ? num(p) : 'port 0'}</text>`).join('') + now;
}
new ResizeObserver(drawSweep).observe(chart);
let wait;
function setPort(p) {
  port = p;
  $('#port-now').textContent = p == null ? 'Attacks on their recorded ports' : `Every attack aimed at port ${num(p)}`;
  $('#port-reset').disabled = p == null;
  drawSweep(); clearTimeout(wait);
  if (det) wait = setTimeout(scoreHeldout, 60);
}
slider.oninput = () => setPort(+slider.value);
$('#port-reset').onclick = () => { slider.value = 80; setPort(null); };

/* ---------- you against the network ---------- */
const services = { 21: 'FTP', 22: 'SSH', 53: 'DNS', 80: 'web', 88: 'Kerberos', 123: 'time sync', 137: 'NetBIOS', 139: 'file sharing', 389: 'LDAP', 443: 'secure web', 445: 'file sharing', 465: 'email', 8080: 'web' };
const span = us => us < 1000 ? `${num(us)} µs` : us < 1e6 ? `${num(us / 1000)} ms` : `${num(us / 1e6)} s`;
const size = b => b < 1000 ? `${num(b)} bytes` : `${num(b / 1000)} kB`;
let game;
function newGame() {
  const pick = (ls, n) => shuffle(heldout.filter(f => ls.includes(f.label))).slice(0, n);
  game = { i: 0, done: [], flows: shuffle([...pick(['BENIGN'], 5), ...pick(trained, 3), ...pick(['Bot', 'Web Attack - Brute Force', 'Web Attack - XSS'], 2)]) };
  drawGame();
}
function drawGame(said) {
  const { i, flows, done } = game, over = i >= flows.length, at = said == null ? i : i - 1, f = flows[Math.min(at, 9)];
  const you = done.filter(d => d.you).length, it = done.filter(d => d.net).length;
  $('#score').replaceChildren(...[['You', 'you', you], ['Network', 'net', it]].map(([name, k, n]) => el('div', {}, el('span', { textContent: name }),
    el('span', { className: 'pips' }, ...flows.map((_, j) => el('i', { className: done[j] ? (done[j][k] ? 'won' : 'lost') : '' }))), el('b', { textContent: n }))));
  const box = $('#duel-card');
  if (over && said == null) {
    const again = el('button', { type: 'button', className: 'solid', textContent: 'Play again' });
    again.onclick = newGame;
    box.replaceChildren(el('h3', { textContent: you > it ? `You beat the network, ${you} to ${it}` : you === it ? `A draw at ${you} each` : `The network wins, ${it} to ${you}` }),
      el('p', { textContent: 'Two of the ten were attacks it never trained on, such as bots. That’s usually where you can win.' }), again);
    return;
  }
  const strip = el('canvas', { width: 65, height: 1, className: 'strip' }); paint(strip, det.scale(f.raw));
  const v = n => f.raw[det.features.indexOf(n)], p = v('Destination Port');
  const facts = [['Going to port', services[p] ? `${p} (${services[p]})` : `${p}`], ['Lasted', span(v('Flow Duration'))],
    ['Packets out and back', `${num(v('Total Fwd Packets'))} and ${num(v('Total Backward Packets'))}`],
    ['Data out and back', `${size(v('Total Length of Fwd Packets'))} and ${size(v('Total Length of Bwd Packets'))}`],
    ['Longest silence', span(v('Flow IAT Max'))]];
  const list = el('dl', {}, ...facts.map(([k, t]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: t }))));
  const foot = el('div', { className: 'answer' });
  if (said == null) for (const attack of [false, true]) {
    const b = el('button', { type: 'button', textContent: attack ? 'Attack' : 'Benign', className: attack ? 'alarm' : 'solid' });
    b.onclick = () => {
      const truth = f.label !== 'BENIGN', c = det.classify(f.raw, net);
      game.done.push({ you: attack === truth, net: c.attack === truth }); game.i++;
      drawGame({ right: attack === truth, netRight: c.attack === truth, c });
      $('#duel-card button').focus({ preventScroll: true });
    };
    foot.append(b);
  } else {
    const b = el('button', { type: 'button', className: 'solid', textContent: over ? 'See the result' : 'Next connection' });
    b.onclick = () => drawGame();
    foot.append(el('p', { textContent: `${said.right ? 'Right' : 'Not this time'}. It was ${f.label === 'BENIGN' ? 'benign' : f.label}. The network said ${plain(said.c.label).replace('Benign', 'benign')}${said.netRight ? '' : ', which is wrong'}.` }), b);
  }
  box.replaceChildren(el('p', { className: 'round', textContent: `Connection ${at + 1} of ${flows.length}` }), strip, list, foot);
}

/* ---------- notebook results ---------- */
const models = [['Random forest', .9986, .857, 'Random Forest'], ['Decision tree', .9981, .855, 'Decision Tree'], ['1D CNN', .9904, .71, 'CNN'], ['LSTM', .9730, .67, 'LSTM'],
  ['Feedforward', .9748, .66, 'FNN'], ['Logistic regression', .9782, .6445, 'Logistic Regression'], ['Gradient boosting', .9675, .608, 'Gradient Boosting'], ['AdaBoost', .8568, .134, 'AdaBoost (SAMME)']];
const key = el('div'); key.innerHTML = '<span><i class="f"></i>Macro F1</span><span><i></i>Accuracy</span>';
results().then(({ labels, perClass }) => {
  const show = (button, name, id) => {
    press($$('#race .r[aria-pressed]'), button);
    const [precision, recall] = perClass[id];
    $('#detail').replaceChildren(el('h3', { textContent: `${name}: how it handles each traffic type` }),
      el('p', { textContent: 'Caught is the share of that type it found. Trusted is how often it was right when it named that type.' }),
      el('div', { className: 'two head' }, el('span'), el('span', { textContent: 'Caught' }), el('span', { textContent: 'Trusted' })),
      ...labels.map((l, i) => el('div', { className: 'two' }, el('span', { textContent: plain(l) }), ...[recall[i], precision[i]].map(v => {
        const bar = el('i', { className: v < .5 ? 'low' : '' }); bar.style.width = v * 100 + '%';
        return el('span', { className: 'cell' }, el('span', { className: 't' }, bar), el('em', { textContent: Math.round(v * 100) + '%' }));
      }))));
  };
  const rows = models.map(([name, acc, f1, id]) => {
    const plot = el('span', { className: 'p' }), put = (tag, cls, x, text = '') => { const n = el(tag, { className: cls, textContent: text }); n.style.left = x * 100 + '%'; plot.append(n); return n; };
    put('u', '', f1).style.width = (acc - f1) * 100 + '%';
    put('i', 'f', f1); put('i', '', acc); put('em', 'f', f1, f1.toFixed(2)); put('em', '', acc, (acc * 100).toFixed(1) + '%');
    const r = el('button', { type: 'button', className: 'r' }, el('span', { textContent: name }), plot);
    r.setAttribute('aria-pressed', 'false'); r.onclick = () => show(r, name, id);
    return r;
  });
  $('#race').append(el('div', { className: 'r names' }, el('span'), key), ...rows);
  show(rows[4], 'Feedforward', 'FNN');
});

/* ---------- start ---------- */
try {
  ({ det, flows: heldout } = await load());
  // Real flows, arranged into bursts so each attack's pattern is visible.
  const pool = {}; heldout.forEach(f => (pool[f.label] ??= []).push(f));
  const used = {}, take = (l, n) => { for (let i = 0; i < n; i++) { used[l] ??= 0; queue.push(pool[l][used[l]++ % pool[l].length]); } };
  for (let lap = 0; lap < 4; lap++)
    [['BENIGN', 4], ['FTP-Patator', 5], ['BENIGN', 3], ['DoS Hulk', 5], ['BENIGN', 3], ['PortScan', 4], ['Bot', 2], ['BENIGN', 2], ['DDoS', 5],
      ['BENIGN', 3], ['SSH-Patator', 4], ['Web Attack - XSS', 2], ['BENIGN', 2], ['DoS slowloris', 4], ['BENIGN', 2], ['DoS GoldenEye', 4], ['BENIGN', 3], ['DoS Slowhttptest', 4]]
      .forEach(([l, n]) => take(l, n));
  let last; for (let i = 0; i < ROWS; i++) last = addRow(next());
  select(last);
  $('#status').textContent = 'Replaying real CICIDS2017 flows, grouped into bursts for this demo.';
  setPlaying(playing);
  newGame();
  scoreHeldout().then(sweep);
} catch (e) {
  console.error(e);
  $('#status').textContent = 'The model files didn’t load. Serve this folder over HTTP (for example: npx serve docs) and reload.';
}
