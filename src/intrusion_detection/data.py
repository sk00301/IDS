"""Load, clean and split CICIDS2017 flows. Mirrors notebooks/01_preprocessing.ipynb."""

from pathlib import Path

import numpy as np
import pandas as pd

from .config import CLASSES, FEATURES, FLOWS_PER_CLASS, LABEL, OTHER, OTHER_LABELS, SEED, TEST_SIZE


def read_flows(path: str | Path) -> pd.DataFrame:
    """Read one CICFlowMeter CSV and tidy its column names."""
    df = pd.read_csv(path, encoding="utf-8", encoding_errors="replace", on_bad_lines="skip", low_memory=False)
    df.columns = df.columns.str.strip()
    # Some copies of the dataset drop this duplicated column.
    if "Fwd Header Length.1" not in df and "Fwd Header Length" in df:
        df["Fwd Header Length.1"] = df["Fwd Header Length"]
    return df


def load_raw(folder: str | Path) -> pd.DataFrame:
    """Merge every CSV in a folder into one table."""
    files = sorted(Path(folder).glob("*.csv"))
    if not files:
        raise FileNotFoundError(f"No CSV files in {folder}. See data/README.md for the download.")
    return pd.concat([read_flows(f) for f in files], ignore_index=True)


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Drop incomplete rows, duplicates and extreme outliers.

    Blanks in the source files are filled from the row above, as in the notebook. Infinite
    rates, which come from zero-length flows, then become blanks and their rows are dropped.
    """
    df = df.ffill().replace([np.inf, -np.inf], np.nan).dropna().drop_duplicates()
    numeric = df.select_dtypes(include=[np.number])
    spread = numeric.std(ddof=0).replace(0, np.nan)
    extreme = ((numeric - numeric.mean()) / spread).abs() > 3
    return df[extreme.sum(axis=1) < numeric.shape[1] / 2].reset_index(drop=True)


def make_balanced(df: pd.DataFrame, per_class: int = FLOWS_PER_CLASS, seed: int = SEED) -> pd.DataFrame:
    """Sample up to `per_class` flows from each of the nine model classes.

    The original balanced.csv was made outside the notebooks, so this is a reconstruction
    that matches the class counts they report. Labels outside the nine classes are left out.
    """
    labels = df[LABEL].replace(dict.fromkeys(OTHER_LABELS, OTHER))
    parts = []
    for name in CLASSES:
        group = df[labels == name]
        if group.empty:
            raise ValueError(f"No flows labelled {name!r}. Are all eight CSV files present?")
        parts.append(group.sample(min(per_class, len(group)), random_state=seed).assign(**{LABEL: name}))
    return pd.concat(parts, ignore_index=True)


def split(df: pd.DataFrame, seed: int = SEED):
    """Stratified train/test split. Returns x_train, x_test, y_train, y_test with integer labels."""
    from sklearn.model_selection import train_test_split

    x = df[FEATURES].to_numpy(dtype=np.float64)
    y = df[LABEL].map(CLASSES.index).to_numpy()
    return train_test_split(x, y, test_size=TEST_SIZE, random_state=seed, stratify=y)
