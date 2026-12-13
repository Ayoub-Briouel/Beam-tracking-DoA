# Campus adaptation and residual correction

[Open the experiment in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/deepmimo/adaptation/Campus_adaptation.ipynb) · [Notebook source](Campus_adaptation.ipynb) · [Demo](../../campus-beam-demo/README.md)

## Reproduce the experiment

Use a Colab Python runtime with NumPy, pandas, SciPy, Keras, scikit-learn, joblib and Matplotlib. Mount your own Drive. Under `MyDrive/Beam_Tracking/`, prepare these inputs.

| Path | Contents |
| --- | --- |
| `project_runs/figure9_reconstruction_v1/fc_cnn_v1/` | `FC_epoch50.keras` and `scaler.npz` from the [Figure 9 workflow](../../figure9/README.md) |
| `deepmimo/scenarios/asu_campus_3p5/` | Extracted DeepMIMO 3.5 GHz campus files for TX set 1, TX 0 and RX set 0. The notebook reads aod_az, aod_el, power, phase, inter and rx_pos with suffix `_t001_tx000_r000.mat`. |
| `deepmimo/multipath_benchmark_v1/paired_predictions.csv` | Copy the [archived reference file](../results/paired_predictions.csv) here. |

Run cells in order. The notebook creates timestamped output directories. It includes a preliminary 10 m partition to reproduce the random sequence. The fitted models use the subsequent **3 m spatial blocks**. The saved split files identify the exact receiver IDs. The original FC and the raw scenario are external inputs. The offline demo already contains the fitted inference parameters. Retraining may vary by backend. The browser export reads scikit-learn's internal tree representation, which can vary across versions.

## Interpretation

The 100 fixed test receivers occupy 90 blocks. Every receiver in a test block was excluded from fitting and validation. There were 12,137 eligible training positions and 2,407 validation positions. We sampled 7,200 FC training examples with angle balancing. Eight covariance windows each represent 4,096 snapshots of a narrowband Gaussian signal. The simulation uses direct-only and coherent multipath channels at −5, 0 and +5 dB.

1. [Retraining](retraining/) compares the frozen RF model and campus-trained FC. Use [the matched sector](retraining/summary_sector.csv) for the ±50° comparison. The wider ±74° scan is a diagnostic. The reconstructed frozen model at 0 dB scored 8.33% direct and 8.00% multipath. The [earlier waveform study](../README.md) gave 3.0% and 6.3%. The clean checkpoint replay differed, so keep the two protocols separate.
2. [Normalization](normalization/) subtracts one quarter of the covariance trace from each diagonal, then rescales the packed vector. [Fixed-channel results](normalization/noise_floor.csv) isolate the noise-floor effect. Normalization stabilized the response to SNR, with a loss in accuracy at −5 dB relative to the first retrained FC.
3. [Hybrid correction](hybrid/) trains boosted trees on 72,822 examples to predict the signed residual from grid MUSIC. Inputs include peak interpolation, aligned eigenvector components and the two FC heads. We chose the correction scale and tree size on 14,442 validation examples using angle-balanced multipath MAE. The NoFC model omits both neural features.

## Results on held-out positions

Each cell reports the percentage of estimates within ±2.5° over 300 observations. The three noise draws per position share geometry.

| Multipath SNR | MUSIC | Normalized FC | Hybrid | NoFC |
| --- | ---: | ---: | ---: | ---: |
| −5 dB | 84.33 | 74.00 | 96.67 | 96.00 |
| 0 dB | 84.00 | 75.00 | 96.33 | 96.33 |
| +5 dB | 84.00 | 75.00 | 95.33 | 96.00 |

Across the three SNRs, direct-path accuracy was 100% for MUSIC and Hybrid and 91.78% for normalized FC. In multipath, Hybrid improved over MUSIC by 12.00 percentage points (95% spatial bootstrap interval 5.07 to 19.27). The difference from NoFC was 0.00 points (−2.20 to +2.56). The correction has access to sub-grid information while MUSIC uses a 1° grid. These findings apply to this site and sample.

[Per-trial estimates](hybrid/paired.csv) · [By SNR](hybrid/summary.csv) · [Pooled results](hybrid/pooled.csv) · [Block bootstrap](hybrid/block_bootstrap.csv)

![Multipath accuracy and mean angular error](hybrid/multipath.png)
