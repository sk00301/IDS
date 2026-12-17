# Data

The dataset is too large to commit. Download `MachineLearningCSV.zip` from the [CICIDS2017 page](https://www.unb.ca/cic/datasets/ids-2017.html) and put its eight CSV files in `data/raw/`:

```
data/raw/
├── Monday-WorkingHours.pcap_ISCX.csv
├── Tuesday-WorkingHours.pcap_ISCX.csv
├── Wednesday-workingHours.pcap_ISCX.csv
├── Thursday-WorkingHours-Morning-WebAttacks.pcap_ISCX.csv
├── Thursday-WorkingHours-Afternoon-Infilteration.pcap_ISCX.csv
├── Friday-WorkingHours-Morning.pcap_ISCX.csv
├── Friday-WorkingHours-Afternoon-PortScan.pcap_ISCX.csv
└── Friday-WorkingHours-Afternoon-DDos.pcap_ISCX.csv
```

`ids-train` reads this folder directly. The notebooks also write to `data/interim/` and `data/processed/`, so create those two folders before running them.

The final notebook runs also read `data/processed/balanced.csv`, which was made outside the notebooks. `make_balanced()` in [`data.py`](../src/intrusion_detection/data.py) reconstructs it from the class counts they report, so retrained scores may differ slightly.
