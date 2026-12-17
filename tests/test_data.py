import numpy as np
import pandas as pd
import pytest

from intrusion_detection.config import CLASSES, FEATURES, LABEL
from intrusion_detection.data import clean, load_raw, make_balanced, read_flows, split


def test_read_flows_strips_names_and_restores_duplicate_column(tmp_path):
    (tmp_path / "day.csv").write_text(" Destination Port, Fwd Header Length, Label\n80,20,BENIGN\n")
    df = read_flows(tmp_path / "day.csv")
    assert list(df.columns) == ["Destination Port", "Fwd Header Length", "Label", "Fwd Header Length.1"]


def test_load_raw_merges_files_and_explains_an_empty_folder(tmp_path):
    with pytest.raises(FileNotFoundError, match="data/README.md"):
        load_raw(tmp_path)
    for day in ("mon", "tue"):
        (tmp_path / f"{day}.csv").write_text("a, Label\n1,BENIGN\n")
    assert len(load_raw(tmp_path)) == 2


def test_clean_fills_blanks_then_drops_infinite_and_duplicate_rows():
    df = pd.DataFrame({"a": [1.0, np.nan, 3.0, np.inf, 5.0, 5.0], "b": [1, 2, 3, 4, 5, 5], LABEL: "BENIGN"})
    assert clean(df)["a"].tolist() == [1.0, 1.0, 3.0, 5.0]


def test_clean_drops_rows_that_are_extreme_in_most_columns():
    df = pd.DataFrame({"a": [*range(50), 9999], "b": [*range(50), 9999], "c": [*range(50), 1], LABEL: "BENIGN"})
    assert len(clean(df)) == 50


def test_balanced_set_has_nine_classes_and_leaves_out_unlearned_attacks(flows):
    balanced = make_balanced(flows, per_class=20)
    assert balanced[LABEL].value_counts().to_dict() == dict.fromkeys(CLASSES, 20)


def test_split_is_stratified(flows):
    x_train, x_test, y_train, y_test = split(make_balanced(flows, per_class=20))
    assert x_train.shape == (126, len(FEATURES))
    assert np.bincount(y_test).tolist() == [6] * 9
