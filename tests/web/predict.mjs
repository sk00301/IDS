// Prints the web demo's predictions so tests/test_models.py can compare them with Keras.
import { detector, rows } from './load.mjs';

const results = rows.map(r => detector.classify(r.raw, process.argv[2]));
console.log(JSON.stringify({ top: results.map(r => r.top), confidence: results.map(r => r.probs[r.top]) }));
