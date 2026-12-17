"""Convert the trained models and scaler into the JSON files the web demo loads."""

import argparse
import base64
import json
from pathlib import Path

import h5py

from intrusion_detection.config import CLASSES, FEATURES
from intrusion_detection.scaler import Scaler

MODELS = {"fnn": "fnn_balanced.h5", "lstm": "lstm_balanced.h5"}


def read_weights(path: Path) -> dict:
    """Map 'layer/kernel' style names to arrays, leaving out optimiser state."""
    weights = {}

    def visit(name, item):
        if isinstance(item, h5py.Dataset):
            parts = name.split("/")
            weights[f"{parts[0]}/{parts[-1]}"] = item[()]

    with h5py.File(path) as file:
        file["model_weights"].visititems(visit)
    return weights


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument("--out", type=Path, default=Path("docs/assets"))
    args = parser.parse_args()

    blob, tensors, offset = bytearray(), {}, 0
    for prefix, filename in MODELS.items():
        for name, array in read_weights(args.models / filename).items():
            tensors[f"{prefix}/{name}"] = {"shape": array.shape, "offset": offset}
            blob += array.astype("<f2").tobytes()
            offset += array.size
    scaler = Scaler.load(args.models / "scaler.json")
    spec = {"features": FEATURES, "classes": CLASSES, "mean": scaler.mean.tolist(), "std": scaler.std.tolist()}
    (args.out / "weights.json").write_text(json.dumps({"float16": base64.b64encode(blob).decode()}))
    (args.out / "model.json").write_text(json.dumps({**spec, "scaler": scaler.source, "tensors": tensors}))
    print(f"Wrote {offset:,} parameters to {args.out}")


if __name__ == "__main__":
    main()
