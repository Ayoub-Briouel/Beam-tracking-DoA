"""Apply one trained FC and its companion scaler to a Figure 9 feature NPZ."""
import argparse
from pathlib import Path
import keras
import numpy as np
import pandas as pd

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint_dir", type=Path)
    parser.add_argument("features", type=Path)
    parser.add_argument("output_csv", type=Path)
    args = parser.parse_args()
    with np.load(args.features) as data, np.load(args.checkpoint_dir / "scaler.npz") as scaler:
        x = data["X"]
        if x.ndim != 2 or x.shape[1] != 128:
            raise ValueError("Expected 128 packed covariance features per row")
        z = ((x - scaler["mean"]) / scaler["scale"]).astype("float32")
        rows = pd.DataFrame({k:data[k] for k in ("frame","offset_deg") if k in data},
                            index=np.arange(len(x)))
    model = keras.models.load_model(args.checkpoint_dir / "FC_epoch50.keras", compile=False)
    p, a, b = model.predict(z, batch_size=512, verbose=0)
    rows["probability_two"] = p.ravel()
    rows["angle1_deg"] = a.ravel()*148-74
    rows["angle2_deg"] = b.ravel()*148-74
    rows.to_csv(args.output_csv, index=False)
