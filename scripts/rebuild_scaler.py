"""Rebuild models/scaler.json, which the original notebooks never saved.

The training scaler was fitted after SMOTE had made all nine classes equal in size, so its
mean and variance are close to those of an equal-weight mix of the classes. This estimates
them from labelled flows in a public CICIDS2017 sample.

With the original balanced.csv (raw values, not standardised) the exact scaler is available:

    python scripts/rebuild_scaler.py --balanced data/processed/balanced.csv
"""

import argparse

import numpy as np
import pandas as pd

from intrusion_detection.config import CLASSES, FEATURES, LABEL, OTHER, OTHER_LABELS, SEED
from intrusion_detection.data import read_flows, split
from intrusion_detection.scaler import Scaler

SAMPLE = (
    "https://raw.githubusercontent.com/mandalidedeepya22/"
    "Network-Intrusion-Detection-System-CICIDS2017-/HEAD/nids-project/demo/demo_{}.csv"
)


def from_sample(sources: list[str]) -> Scaler:
    flows = pd.concat([read_flows(s)[[*FEATURES, LABEL]] for s in sources])
    flows = flows.replace([np.inf, -np.inf], np.nan).dropna().drop_duplicates()
    labels = flows[LABEL].replace(dict.fromkeys(OTHER_LABELS, OTHER))
    groups = [flows.loc[labels == name, FEATURES] for name in CLASSES]
    mean = np.mean([g.mean() for g in groups], axis=0)
    variance = np.mean([(g**2).mean() for g in groups], axis=0) - mean**2
    std = np.sqrt(np.maximum(variance, 0))
    return Scaler(mean, np.where(std == 0, 1, std), "estimated from a public CICIDS2017 sample")


def from_balanced(path: str) -> Scaler:
    from imblearn.over_sampling import SMOTE

    flows = read_flows(path).rename(columns={"Attack Type": LABEL})
    if flows["Destination Port"].max() < 1000:
        raise SystemExit("These values are already standardised, so a scaler fitted on them can't read raw flows.")
    x_train, _, y_train, _ = split(flows)
    x_train, _ = SMOTE(random_state=SEED).fit_resample(x_train, y_train)
    return Scaler.fit(x_train, "exact, from balanced.csv")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--balanced", help="path to the original balanced.csv")
    parser.add_argument("--sample", nargs="+", default=[SAMPLE.format("balanced"), SAMPLE.format("realistic")])
    parser.add_argument("--out", default="models/scaler.json")
    args = parser.parse_args()
    scaler = from_balanced(args.balanced) if args.balanced else from_sample(args.sample)
    scaler.save(args.out)
    print(f"Saved {args.out} ({scaler.source})")
