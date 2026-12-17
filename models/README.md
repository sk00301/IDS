# Model card

| File | Network | Test accuracy |
|---|---|---|
| `fnn_balanced.h5` | Feedforward: 1,024, 512 and 256 neurons | 99.05% |
| `lstm_balanced.h5` | Two LSTM layers of 128 units, then 128 neurons | 98.36% |
| `scaler.json` | Average and spread of each measurement, needed by both | |

**Input:** 65 flow measurements from CICFlowMeter, in the order listed in [`config.py`](../src/intrusion_detection/config.py), standardised with `scaler.json`.

**Output:** a probability for each of BENIGN, DDoS, DoS GoldenEye, DoS Hulk, DoS Slowhttptest, DoS slowloris, FTP-Patator, Other Attacks and PortScan.

**Training data:** 5,000 CICIDS2017 flows from each class, and 3,219 for "Other Attacks". 30% was held back for testing.

## What to know before using them

- **The scaler is an estimate.** The notebooks never saved the fitted one, so `scripts/rebuild_scaler.py` estimates it from a public sample of the same dataset. On 993 other flows, 96% of benign traffic is classified correctly by the feedforward network and 92% by the LSTM, against 96% and 93% in the notebooks.
- **"Other Attacks" means SSH-Patator.** The class is the same size as SSH-Patator in the cleaned data (3,219 flows), and both networks put SSH-Patator flows there. Other attacks outside the nine classes are mostly called benign.
- **Use them for learning, not protection.** They miss attacks they weren't trained on and can be evaded by changing the destination port.

`ids-predict` builds each network in code and reads only the weights from the `.h5` files. This avoids an error in newer Keras versions, which renamed a class that the LSTM file refers to.
