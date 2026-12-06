# Project files

| Path | Purpose |
| --- | --- |
| [Figure 9 notebooks and guide](figure9/README.md) | Original RF archive to features, mixtures, fitted FC/CNN/SVR models and matched evaluation. |
| [MUSIC implementation](figure9/verification/music.py) | Four-channel covariance, one-source noise subspace, spectrum and peak. |
| [MUSIC verification](figure9/verification/check_music.py) | High-SNR angle fixtures and a receiver comparison using the included NPZ. |
| [Holdout guide](figure9/holdouts/README.md) | Commands for training, resuming, checkpoint inference and regenerating the table and figure from frame predictions. |
| [Holdout training](figure9/holdouts/run.py) | Five session folds, five recording folds and five size-control fits. |
| [Reports](figure9/reports/) | Figure 9, holdout CDF, original test metrics, threshold summary and size-control results. |
| [Two-source evaluation](two_source/) | Held-out mixture predictions, scorer, metrics and figures. |
| [Defense materials](defense/) | Ten-slide 16:9 presentation with speaker notes and an offline PDF. |
| [DeepMIMO campus evaluation](deepmimo/README.md) | Angle audit, 100-position comparison, paired predictions and verified MUSIC spectra. |
