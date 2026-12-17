import { readFileSync } from 'node:fs';
import { createDetector, parseFlows } from '../../docs/js/model.js';

const asset = name => readFileSync(new URL(`../../docs/assets/${name}`, import.meta.url), 'utf8');
export const detector = createDetector(JSON.parse(asset('model.json')), JSON.parse(asset('weights.json')));
export const csv = asset('flows.csv');
export const { rows } = parseFlows(csv, detector.features);
