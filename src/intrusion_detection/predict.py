"""Classify the flows in a CICFlowMeter CSV."""

import argparse
import json
from pathlib import Path

import h5py
import numpy as np
import pandas as pd

from . import models
from .config import BENIGN, CLASSES, FEATURES
from .data import read_flows
from .scaler import Scaler


def classify(flows: pd.DataFrame, model, scaler: Scaler) -> pd.DataFrame:
    """Return the predicted class and its confidence for every complete row."""
    missing = [f for f in FEATURES if f not in flows]
    if missing:
        raise ValueError(f"Missing {len(missing)} of {len(FEATURES)} columns, starting with {missing[0]!r}")
    x = flows[FEATURES].apply(pd.to_numeric, errors="coerce").replace([np.inf, -np.inf], np.nan).dropna()
    if x.empty:
        raise ValueError("No complete rows to classify")
    # The saved models take (65,), (1, 65) or (65, 1) inputs, so the shape identifies the network.
    z = scaler.transform(x.to_numpy(dtype=np.float64)).reshape(-1, *model.input_shape[1:])
    scores = model.predict(z, verbose=0, batch_size=1024)
    best = scores.argmax(axis=1)
    return pd.DataFrame({"prediction": np.array(CLASSES)[best], "confidence": scores.max(axis=1)}, index=x.index)


def load(model_path: str | Path, scaler_path: str | Path):
    """Load a network and its scaler.

    The original .h5 files name Keras classes that newer versions have renamed, so for those
    the architecture is built here and only the weights are read from the file.
    """
    from tensorflow import keras

    if Path(model_path).suffix == ".h5":
        with h5py.File(model_path) as file:
            config = json.loads(file.attrs["model_config"])
        shape = tuple(config["config"]["layers"][0]["config"]["batch_shape"][1:])
        model = models.build(next(name for name in models.BATCH_SIZE if models.input_shape(name) == shape))
        model.load_weights(model_path)
    else:
        model = keras.models.load_model(model_path, compile=False)
    return model, Scaler.load(scaler_path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", help="flows exported by CICFlowMeter, with CICIDS2017 column names")
    parser.add_argument("--model", default="models/fnn_balanced.h5")
    parser.add_argument("--scaler", default="models/scaler.json")
    parser.add_argument("--out", help="write the predictions to this CSV")
    args = parser.parse_args()

    flows = read_flows(args.csv)
    try:
        result = classify(flows, *load(args.model, args.scaler))
    except ValueError as error:
        raise SystemExit(f"{args.csv}: {error}") from None
    flagged = (result.prediction != BENIGN).sum()
    print(f"{flagged:,} of {len(result):,} flows flagged as attacks")
    print(result.prediction.value_counts().to_string())
    if len(flows) > len(result):
        print(f"Skipped {len(flows) - len(result):,} incomplete rows")
    if args.out:
        result.to_csv(args.out, index_label="row")


if __name__ == "__main__":
    main()
