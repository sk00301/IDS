"""The three network architectures, as trained in the notebooks on the balanced data."""

import numpy as np

from .config import CLASSES, FEATURES

LEARNING_RATE = 8e-5
BATCH_SIZE = {"fnn": 64, "lstm": 128, "cnn": 128}


def input_shape(name: str) -> tuple[int, ...]:
    """The shape each network expects for one flow."""
    n = len(FEATURES)
    return {"fnn": (n,), "lstm": (1, n), "cnn": (n, 1)}[name]


def reshape(x: np.ndarray, name: str) -> np.ndarray:
    return x.reshape(-1, *input_shape(name))


def build(name: str):
    """Return a compiled, untrained network: 'fnn', 'lstm' or 'cnn'."""
    from tensorflow import keras
    from tensorflow.keras import layers

    body = {
        "fnn": lambda: [
            layers.Dense(1024, activation="relu"),
            layers.Dropout(0.3),
            layers.Dense(512, activation="relu"),
            layers.Dropout(0.3),
            layers.Dense(256, activation="relu"),
            layers.Dropout(0.3),
        ],
        "lstm": lambda: [
            layers.LSTM(128, return_sequences=True),
            layers.LSTM(128),
            layers.Dropout(0.5),
            layers.Dense(128, activation="relu"),
            layers.Dropout(0.5),
        ],
        "cnn": lambda: [
            layers.Conv1D(196, 3, activation="relu"),
            layers.MaxPooling1D(2),
            layers.Conv1D(390, 3, activation="relu"),
            layers.MaxPooling1D(2),
            layers.Flatten(),
            layers.Dense(390, activation="relu"),
            layers.Dropout(0.5),
        ],
    }[name]()
    model = keras.Sequential(
        [keras.Input(input_shape(name)), *body, layers.Dense(len(CLASSES), activation="softmax")], name=name
    )
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=LEARNING_RATE),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model
