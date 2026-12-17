import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFlows } from '../../docs/js/model.js';
import { csv, detector, rows } from './load.mjs';

test('reads every bundled flow', () => {
  assert.equal(rows.length, 993);
  assert.equal(rows[0].raw.length, 65);
});

test('probabilities add up to one for both networks', () => {
  for (const net of ['fnn', 'lstm']) {
    const total = detector.classify(rows[0].raw, net).probs.reduce((a, b) => a + b);
    assert.ok(Math.abs(total - 1) < 1e-6);
  }
});

test('the layer view agrees with the classifier', () => {
  const { probs } = detector.classify(rows[0].raw, 'fnn');
  assert.deepEqual(detector.trace(rows[0].raw).at(-1), probs);
});

test('names missing columns and skips incomplete rows', () => {
  assert.equal(parseFlows('Destination Port,Label\n80,BENIGN', detector.features).missing.length, 64);
  const [head, first] = csv.split('\n');
  const broken = first.replace(/^[^,]*/, 'Infinity');
  const { rows: kept, skipped } = parseFlows([head, first, broken].join('\n'), detector.features);
  assert.deepEqual([kept.length, skipped], [1, 1]);
});
