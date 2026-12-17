// Helpers shared by both pages.
import { createDetector, parseFlows } from './model.js';

export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const rest = () => new Promise(r => setTimeout(r));
export const num = n => n.toLocaleString('en', { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 });
export const pct = p => p > .9995 ? '100%' : (p * 100).toFixed(1) + '%';
export const plain = l => l === 'BENIGN' ? 'Benign' : l;
export const trained = ['DDoS', 'DoS Hulk', 'DoS GoldenEye', 'DoS slowloris', 'DoS Slowhttptest', 'PortScan', 'FTP-Patator', 'SSH-Patator'];
export const unseen = ['Bot', 'Web Attack - Brute Force', 'Web Attack - XSS', 'Web Attack - Sql Injection', 'Infiltration', 'Heartbleed'];
// The network's "Other Attacks" output only ever learned SSH-Patator.
export const matches = (truth, label) => label === (truth === 'SSH-Patator' ? 'Other Attacks' : truth);
export const press = (group, b) => group.forEach(x => x.setAttribute('aria-pressed', x === b));
export const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Heat scale for panels. 0 is the training average, 1 is far above it, negative is below it.
const ramp = [[44, 36, 57], [109, 44, 112], [210, 67, 106], [255, 146, 87], [255, 233, 189]];
export function heat(t) {
  if (t < 0) return ramp[0].map((v, k) => v + ([29, 24, 38][k] - v) * Math.min(-t, 1));
  const p = Math.min(t, 1) * 4, i = Math.min(Math.floor(p), 3);
  return ramp[i].map((v, k) => v + (ramp[i + 1][k] - v) * (p - i));
}
export function paint(canvas, z) {                 // one connection as a strip of 65 cells
  const c = canvas.getContext('2d'), img = c.createImageData(65, 1);
  z.forEach((v, i) => img.data.set([...heat(v < 0 ? v : Math.sqrt(Math.min(v / 3, 1))), 255], i * 4));
  c.putImageData(img, 0, 0);
}

const get = async f => { const r = await fetch('assets/' + f); if (!r.ok) throw new Error(f); return r; };
export const results = () => get('results.json').then(r => r.json());
export async function load() {
  const [spec, weights, text] = await Promise.all([get('model.json').then(r => r.json()), get('weights.json').then(r => r.json()), get('flows.csv').then(r => r.text())]);
  const det = createDetector(spec, weights);
  return { det, flows: parseFlows(text, det.features).rows };
}
