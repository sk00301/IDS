// The two trained networks, run in plain JavaScript. No ML library.

function halfToFloat(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

const relu = v => { for (let i = 0; i < v.length; i++) if (v[i] < 0) v[i] = 0; return v; };
const sigmoid = x => 1 / (1 + Math.exp(-x));
function softmax(v) {
  const m = Math.max(...v), e = Array.from(v, x => Math.exp(x - m)), t = e.reduce((a, b) => a + b);
  return e.map(x => x / t);
}

export function createDetector(spec, weights) {
  const bytes = Uint8Array.from(atob(weights.float16), c => c.charCodeAt(0));
  const half = new Uint16Array(bytes.buffer), T = {};
  for (const [name, t] of Object.entries(spec.tensors)) {
    const n = t.shape.reduce((a, b) => a * b, 1), a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = halfToFloat(half[t.offset + i]);
    T[name] = a;
  }

  function dense(x, name) {
    const K = T[name + '/kernel'], y = Float32Array.from(T[name + '/bias']), n = y.length;
    for (let i = 0; i < x.length; i++) {
      const xi = x[i];
      if (xi === 0) continue;                     // most ReLU outputs are zero
      for (let j = 0, k = i * n; j < n; j++, k++) y[j] += xi * K[k];
    }
    return y;
  }

  // One time step from a zero state, which is how the LSTM was trained (input shape 1 x 65).
  function lstm(x, name) {
    const z = dense(x, name), n = z.length / 4, h = new Float32Array(n);
    for (let i = 0; i < n; i++)
      h[i] = sigmoid(z[3 * n + i]) * Math.tanh(sigmoid(z[i]) * Math.tanh(z[2 * n + i]));
    return h;
  }

  const nets = {
    fnn: x => dense(relu(dense(relu(dense(relu(dense(x, 'fnn/dense_12')), 'fnn/dense_13')), 'fnn/dense_14')), 'fnn/dense_15'),
    lstm: x => dense(relu(dense(lstm(lstm(x, 'lstm/lstm_4'), 'lstm/lstm_5'), 'lstm/dense_4')), 'lstm/dense_5'),
  };

  const scale = raw => Float32Array.from(raw, (v, i) => (v - spec.mean[i]) / spec.std[i]);

  function classify(raw, net = 'fnn') {
    const probs = softmax(nets[net](scale(raw)));
    let top = 0;
    probs.forEach((p, i) => { if (p > probs[top]) top = i; });
    return { top, label: spec.classes[top], attack: top !== 0, probs };
  }

  // How much the verdict leans on each measurement: swap it for the training average and see how far
  // the winning class's lead over the runner-up shrinks. (Scores before softmax, which saturates.)
  function explain(raw, net, top) {
    const x = scale(raw);
    const lead = () => {
      const s = nets[net](x);
      let next = -Infinity;
      for (let j = 0; j < s.length; j++) if (j !== top && s[j] > next) next = s[j];
      return s[top] - next;
    };
    const base = lead();
    return spec.features.map((name, i) => {
      const keep = x[i]; x[i] = 0;
      const now = lead(); x[i] = keep;
      return { i, name, drop: base - now, flips: now < 0 };
    }).sort((a, b) => b.drop - a.drop);
  }

  // Every layer's activations for one flow through the feedforward network, and the links between layers.
  const layers = ['dense_12', 'dense_13', 'dense_14', 'dense_15'].map(n => 'fnn/' + n);
  function trace(raw) {
    const acts = [scale(raw)];
    layers.forEach((n, i) => { const y = dense(acts[i], n); acts.push(i < 3 ? relu(y) : softmax(y)); });
    return acts;
  }
  const weight = (layer, from, to) => T[layers[layer] + '/kernel'][from * T[layers[layer] + '/bias'].length + to];

  return { ...spec, scale, classify, explain, trace, weight };
}

// CICFlowMeter CSV -> { rows: [{raw, label}], skipped }
export function parseFlows(text, features, limit = 20000) {
  const lines = text.split(/\r?\n/), head = lines[0].replace(/^﻿/, '').split(',').map(s => s.trim().replace(/^"|"$/g, ''));
  const at = features.map(f => {
    const i = head.indexOf(f);
    return i < 0 && f === 'Fwd Header Length.1' ? head.indexOf('Fwd Header Length') : i;
  });
  const missing = features.filter((_, i) => at[i] < 0);
  if (missing.length) return { missing, rows: [], skipped: 0, truncated: false };
  const labelAt = head.indexOf('Label'), rows = [];
  let skipped = 0, n = 1;
  for (; n < lines.length && rows.length < limit; n++) {
    if (!lines[n].trim()) continue;
    const c = lines[n].split(','), raw = at.map(i => (c[i] ?? '').trim() === '' ? NaN : Number(c[i]));
    if (raw.every(Number.isFinite)) rows.push({ raw, label: labelAt < 0 ? null : c[labelAt].trim() });
    else skipped++;
  }
  return { missing, rows, skipped, truncated: lines.slice(n).some(l => l.trim()) };
}
