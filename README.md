# Network intrusion detection on CICIDS2017

[![CI](https://github.com/sk00301/IDS/actions/workflows/ci.yml/badge.svg)](https://github.com/sk00301/IDS/actions/workflows/ci.yml)

Machine learning models that classify network traffic as benign or as a specific kind of attack. The project compares eight models on 2.5 million labelled flows, and includes a web demo that runs the trained neural networks in the browser, with no server.

![The web demo classifying network flows, with each flow drawn as a strip of 65 coloured cells](.github/images/demo.png)

<!-- After deploying, add your link here: **[Try the live demo](https://your-project.vercel.app)** -->

## Results

Scores are from the notebooks. Macro F1 counts every traffic type equally, so it shows how a model copes with rare attacks.

**Full data:** 15 traffic types, 756,240 test flows

| Model | Accuracy | Macro F1 |
|---|---|---|
| Random forest | 99.86% | 0.86 |
| Decision tree | 99.81% | 0.85 |
| 1D CNN | 99.04% | 0.71 |
| Logistic regression | 97.82% | 0.64 |
| Feedforward network | 97.48% | 0.66 |
| LSTM | 97.30% | 0.67 |
| Gradient boosting | 96.75% | 0.61 |
| AdaBoost | 85.68% | 0.13 |

**Balanced data:** nine classes, 12,966 test flows

| Model | Accuracy | Macro F1 | Saved model |
|---|---|---|---|
| 1D CNN | 99.22% | 0.99 | not saved |
| Feedforward network | 99.05% | 0.99 | `models/fnn_balanced.h5` |
| LSTM | 98.36% | 0.98 | `models/lstm_balanced.h5` |

The two tables can't be compared directly. The balanced set leaves out most of the rare attacks, which makes it easier.

## Quick start

You need Python 3.10 or newer, in a version [TensorFlow supports](https://www.tensorflow.org/install/pip).

```bash
git clone https://github.com/sk00301/IDS.git
cd IDS
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e .
```

Classify flows with a saved model. The repo includes 993 labelled flows to try:

```bash
ids-predict docs/assets/flows.csv
ids-predict my_flows.csv --model models/lstm_balanced.h5 --out predictions.csv
```

Train from scratch, once you have [downloaded the dataset](data/README.md). `--model` takes `fnn`, `lstm` or `cnn`.

```bash
ids-train --data data/raw --model fnn --out runs/fnn
```

This saves the model, its scaler and its test scores together. Loading the full dataset needs plenty of memory, so close other programs first.

## Web demo

```bash
npx serve docs
```

`docs/` is a static site with no build step.

**Deploy on Vercel:** import this repo and click Deploy. [`vercel.json`](vercel.json) sets the output folder, short URLs and security headers, so leave the project settings as they are. Every push to `main` then updates the site.

After changing a model, refresh the demo's files with `python scripts/export_web.py`.

## How it works

1. **Clean.** Merge eight daily files (2,830,743 rows), then remove incomplete rows and 307,078 duplicates. 2,520,798 remain.
2. **Balance.** Take up to 5,000 flows from each of nine classes.
3. **Split.** Hold back 30% of every class for testing.
4. **Oversample and scale.** SMOTE evens out the training classes, and each of the 65 measurements is standardised. Both use training flows only.
5. **Train.** 30 epochs with Adam.

The demo's project page explains each step with animations.

## Project structure

```
├── src/intrusion_detection/   Python package: cleaning, training, prediction
├── notebooks/                 Original experiments with their outputs, in order
├── models/                    Trained networks, scaler and model card
├── docs/                      Web demo (static site)
├── scripts/                   Rebuild the scaler, export models to the demo
├── tests/                     Python and JavaScript tests
├── data/                      Dataset goes here (not committed)
└── vercel.json                Deployment settings for the web demo
```

## Limitations

- **Attacks it never learned get through.** The saved networks don't recognise bots, web attacks, infiltration or Heartbleed, and label most of them benign.
- **It relies on port numbers.** Of 211 sample attacks, the feedforward network flags all 211 as recorded, but only 88 when they're moved to port 50000.
- **The traffic is old.** CICIDS2017 was recorded in a lab in 2017, and random splits put flows from the same attack in both training and test sets. Expect lower scores on a real network.
- **It isn't a live sensor.** It reads flows already measured by CICFlowMeter.

The [model card](models/README.md) has the details.

## Development

```bash
pip install -e ".[dev]"
pytest                  # includes a check that the web demo matches Keras
npm test                # needs Node.js 20 or newer
ruff check . && ruff format .
```

GitHub Actions runs the same checks on every push. To open the notebooks, install `".[notebooks]"`.

## Credits

Data: Iman Sharafaldin, Arash Habibi Lashkari and Ali A. Ghorbani, "Toward Generating a New Intrusion Detection Dataset and Intrusion Traffic Characterization", ICISSP 2018. [CICIDS2017](https://www.unb.ca/cic/datasets/ids-2017.html), Canadian Institute for Cybersecurity.

The demo's sample flows come from [Eshalkhan7/network-intrusion-detection-ml](https://github.com/Eshalkhan7/network-intrusion-detection-ml), and the scaler is estimated from samples in [mandalidedeepya22/Network-Intrusion-Detection-System-CICIDS2017-](https://github.com/mandalidedeepya22/Network-Intrusion-Detection-System-CICIDS2017-). Both are subsets of CICIDS2017. The typeface is Host Grotesk, under the SIL Open Font License.

## License

The code is under the [MIT License](LICENSE). The dataset has its own terms.
