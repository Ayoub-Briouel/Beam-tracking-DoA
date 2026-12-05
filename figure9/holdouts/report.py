"""Regenerate the holdout table and empirical CDF from saved frame predictions."""
import argparse
from pathlib import Path
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

METHODS = {"FC · familiar recording": "with_deg", "FC · unseen recording": "recording_holdout_deg",
           "FC · unseen session": "without_deg", "MUSIC": "music_deg"}

def report(path, out):
    p = pd.read_csv(path)
    keys = ["recording", "frame", "offset_deg"]
    if (len(p) != 1249 or p.duplicated(keys).any() or not p.offset_deg.eq(0).all()
            or p.recording.nunique() != 75 or p.session.nunique() != 5):
        raise ValueError("Expected the 1,249 matched zero-offset frames from 75 bags and five sessions")
    if not np.isfinite(p[["nominal_deg", *METHODS.values()]]).all().all():
        raise ValueError("Invalid angles or predictions")
    out.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(8, 5))
    scores = []
    for (label, col), color, style in zip(METHODS.items(),
            ["#1769aa", "#c45909", "#733f98", "#444444"], ["-", "-", "--", ":"]):
        err = (p[col] - p.nominal_deg).abs()
        hit = err.le(2.5)
        scores.append([label, len(p), int(hit.sum()), 100*hit.mean(),
                       100*hit.groupby(p.session).mean().mean(), err.groupby(p.session).mean().mean()])
        x = np.unique(np.r_[0, err[err <= 20], 20])
        ax.step(x, np.searchsorted(np.sort(err), x, side="right") / len(err),
                where="post", label=label, color=color, linestyle=style, linewidth=2)
    table = pd.DataFrame(scores, columns=["method","frames","hits","frame_pct",
                                         "session_pct","session_mae_deg"])
    table.to_csv(out / "holdout_summary.csv", index=False, float_format="%.2f")
    print(table.round(2).to_string(index=False))
    ax.axvline(2.5, color="0.55", linewidth=1)
    ax.set(xlim=(0,20), ylim=(0,1.02), xlabel="Absolute angle error (°)",
           ylabel="Cumulative fraction of test frames",
           title="Single-source angle accuracy across recording and session holdouts")
    ax.grid(alpha=.2)
    ax.legend()
    fig.tight_layout()
    for ext in ("png","pdf"):
        fig.savefig(out / f"matched_error_cdf.{ext}", dpi=220, bbox_inches="tight")
    plt.close(fig)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("predictions", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    report(args.predictions, args.out)
