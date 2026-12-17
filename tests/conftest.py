from pathlib import Path

import pytest

from intrusion_detection.data import read_flows

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="session")
def root():
    return ROOT


@pytest.fixture(scope="session")
def flows():
    """993 labelled CICIDS2017 flows, shared with the web demo."""
    return read_flows(ROOT / "docs/assets/flows.csv")
