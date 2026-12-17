"""Train a network on CICIDS2017 and save it with its scaler and test scores."""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from . import models
from .config import CLASSES, FLOWS_PER_CLASS, SEED
from .data import clean, load_raw, make_balanced, split
from .scaler import Scaler


def train(flows: pd.DataFrame, name: str, out: str | Path, epochs: int = 30) -> dict:
    """Split, oversample, scale, fit and score. Returns scikit-learn's classification report."""
    from imblearn.over_sampling import SMOTE
    from sklearn.metrics import classification_report
    from tensorflow import keras

    keras.utils.set_random_seed(SEED)
    x_train, x_test, y_train, y_test = split(flows)
    # Oversampling and scaling see the training side only, so the test flows stay untouched.
    x_train, y_train = SMOTE(random_state=SEED).fit_resample(x_train, y_train)
    scaler = Scaler.fit(x_train)
    x_train, x_test = (models.reshape(scaler.transform(x), name) for x in (x_train, x_test))

    model = models.build(name)
    model.fit(
        x_train, y_train, epochs=epochs, batch_size=models.BATCH_SIZE[name], validation_data=(x_test, y_test), verbose=2
    )
    predicted = np.argmax(model.predict(x_test, verbose=0), axis=1)
    names = range(len(CLASSES))
    print(classification_report(y_test, predicted, labels=names, target_names=CLASSES, zero_division=0))
    report = classification_report(
        y_test, predicted, labels=names, target_names=CLASSES, zero_division=0, output_dict=True
    )

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    model.save(out / f"{name}.keras")
    scaler.save(out / "scaler.json")
    (out / f"{name}_metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", default="data/raw", help="folder with the eight CICIDS2017 CSV files")
    parser.add_argument("--model", choices=list(models.BATCH_SIZE), default="fnn")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--per-class", type=int, default=FLOWS_PER_CLASS)
    parser.add_argument("--out", default="runs/latest", help="folder for the model, scaler and scores")
    args = parser.parse_args()

    raw = load_raw(args.data)
    cleaned = clean(raw)
    print(f"{len(raw):,} flows read, {len(cleaned):,} left after cleaning")
    train(make_balanced(cleaned, args.per_class), args.model, args.out, args.epochs)
    print(f"Saved to {args.out}")


if __name__ == "__main__":
    main()
