"""A standard scaler stored as readable JSON, so it can ship beside the model."""

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .config import FEATURES


@dataclass
class Scaler:
    mean: np.ndarray
    std: np.ndarray
    source: str = "training data"

    @classmethod
    def fit(cls, x: np.ndarray, source: str = "training data") -> "Scaler":
        std = x.std(axis=0)
        return cls(x.mean(axis=0), np.where(std == 0, 1, std), source)

    def transform(self, x: np.ndarray) -> np.ndarray:
        return ((x - self.mean) / self.std).astype(np.float32)

    def save(self, path: str | Path) -> None:
        values = {f: [float(m), float(s)] for f, m, s in zip(FEATURES, self.mean, self.std, strict=True)}
        Path(path).write_text(json.dumps({"source": self.source, "mean_and_std": values}, indent=2) + "\n")

    @classmethod
    def load(cls, path: str | Path) -> "Scaler":
        saved = json.loads(Path(path).read_text())
        mean, std = zip(*(saved["mean_and_std"][f] for f in FEATURES), strict=True)
        return cls(np.array(mean), np.array(std), saved["source"])
