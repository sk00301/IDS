import json
import shutil
import subprocess

import h5py
import numpy as np
import pytest

from intrusion_detection import models
from intrusion_detection.config import CLASSES, FEATURES, LABEL
from intrusion_detection.data import make_balanced
from intrusion_detection.predict import classify, load
from intrusion_detection.scaler import Scaler
from intrusion_detection.train import train

SAVED = {"fnn": "fnn_balanced.h5", "lstm": "lstm_balanced.h5"}


@pytest.fixture(scope="module", params=SAVED)
def saved(request, root):
    return request.param, *load(root / "models" / SAVED[request.param], root / "models/scaler.json")


def test_architecture_matches_the_saved_model(saved, root):
    name, model, _ = saved
    with h5py.File(root / "models" / SAVED[name]) as file:
        sizes = []
        file["model_weights"].visititems(lambda _, item: sizes.append(getattr(item, "size", 0)))
    assert model.count_params() == sum(sizes)


def test_saved_model_recognises_its_attacks(saved, flows):
    _, model, scaler = saved
    result = classify(flows, model, scaler)
    truth = flows[LABEL].replace("SSH-Patator", "Other Attacks")
    known_attack = truth.isin(CLASSES[1:])
    assert (result.prediction[known_attack] == truth[known_attack]).mean() > 0.95
    assert (result.prediction[truth == "BENIGN"] == "BENIGN").mean() > 0.9


def test_web_demo_matches_keras(saved, flows, root):
    node = shutil.which("node")
    if not node:
        pytest.skip("Node.js is not installed")
    name, model, scaler = saved
    web = json.loads(subprocess.check_output([node, root / "tests/web/predict.mjs", name], text=True))
    result = classify(flows, model, scaler)
    assert [CLASSES[i] for i in web["top"]] == result.prediction.tolist()
    np.testing.assert_allclose(web["confidence"], result.confidence, atol=2e-3)


def test_classify_reports_missing_columns(flows):
    with pytest.raises(ValueError, match="Missing 1 of 65 columns, starting with 'Flow Duration'"):
        classify(flows.drop(columns="Flow Duration"), None, None)


def test_scaler_round_trip(tmp_path):
    x = np.random.default_rng(0).normal(5, 2, (50, len(FEATURES)))
    x[:, 3] = 7  # a constant column must not divide by zero
    scaler = Scaler.fit(x)
    scaler.save(tmp_path / "scaler.json")
    z = Scaler.load(tmp_path / "scaler.json").transform(x)
    np.testing.assert_allclose(z.mean(axis=0), 0, atol=1e-5)
    assert np.isfinite(z).all()


@pytest.mark.parametrize("name", models.BATCH_SIZE)
def test_training_saves_everything_prediction_needs(name, flows, tmp_path):
    report = train(make_balanced(flows, per_class=20), name, tmp_path, epochs=1)
    assert set(CLASSES) <= set(report)
    result = classify(flows.head(5), *load(tmp_path / f"{name}.keras", tmp_path / "scaler.json"))
    assert len(result) == 5
