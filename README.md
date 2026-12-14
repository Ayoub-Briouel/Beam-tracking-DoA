# Beam Tracking and Direction of Arrival Estimation

**Ayoub Briouel & Hind Oufqir**<br>
Faculty of Sciences of Tétouan · Abdelmalek Essaâdi University

[Run the demo](#6-interactive-demo) · [Colab notebooks](#7-reproduce-the-experiments) · [Results](results/) · [Cite this work](CITATION.cff)

## 1. Abstract

We compare MUSIC, DeepAoANet and a learned correction of MUSIC on a four-element array. We study two questions. How accurately can we estimate the arrival angle from recorded radio signals? How does that estimate affect a simulated downlink when two users cross?

On the DeepMIMO campus multipath benchmark, the hybrid estimator placed **96.11%** of estimates within ±2.5° of the reference. Grid MUSIC reached **84.11%**. A correction trained without neural features also reached 96.11%, so this comparison does not establish an accuracy gain from the neural inputs alone.

![Multipath accuracy and angular error by signal-to-noise ratio](assets/figures/multipath.png)

## 2. Signal processing

```mermaid
flowchart LR
    A[KerberosSDR recordings] --> C[Array covariance]
    B[DeepMIMO channel simulation] --> C
    C --> D[MUSIC spectrum]
    C --> E[DeepAoANet]
    D --> F[Hybrid correction]
    E --> F
    D --> G[Direction estimate]
    E --> G
    F --> G
    G --> H[Beam steering]
    H --> I[SINR and outage]
```

For four synchronized channels we form the covariance $R = XX^H/N$ from $N$ complex samples. MUSIC scans a 1° grid using the noise subspace. The normalized fully connected network (FC) uses covariance features. On campus data, boosted trees predict the residual angle from the MUSIC peak, array features and FC outputs. We select the correction on validation data.

## 3. Data and experimental design

| Study | Input | Evaluation |
| --- | --- | --- |
| KerberosSDR | 75 LoRa recordings from five sessions | 1,249 test frames with five synthetic shifts each |
| Two sources | 360 held-out frames | 6,300 synthetic mixtures |
| DeepMIMO | ASU campus at 3.5 GHz, four-element linear array | 100 held-out receivers, three noise draws and −5, 0, +5 dB SNR |
| Live tracking | Simulated pilots and a shared downlink | Two moving users, 200 time steps per trial |

The campus split excludes the 3 m spatial blocks containing test receivers from training and validation. Each channel condition has 900 observations. Repeated noise draws share the same receiver geometry.

## 4. Results

### DeepMIMO · multipath

| Method | Within ±2.5° | MAE | RMSE |
| --- | ---: | ---: | ---: |
| MUSIC | 84.11% | 1.181° | 1.580° |
| Normalized DeepAoANet FC | 74.67% | 1.956° | 2.466° |
| Hybrid | **96.11%** | **0.829°** | 1.193° |
| Correction without FC | **96.11%** | 0.836° | **1.189°** |

[Direct and multipath scores](results/deepmimo/hybrid/pooled.csv) · [Paired predictions](results/deepmimo/hybrid/paired.csv) · [Spatial bootstrap](results/deepmimo/hybrid/block_bootstrap.csv)

### KerberosSDR · single and multiple sources

Across 6,245 single-source examples, mean absolute error was **3.42° for FC**, 4.12° for CNN, 4.56° for SVR and 32.60° for MUSIC. At zero synthetic shift, FC accuracy within ±2.5° fell from 82.71% on familiar recordings to 12.41% on unseen recordings and 8.01% on unseen sessions.

![Error distribution and effect of synthetic angular shifts](assets/figures/kerberos.png)

FC detected two sources in 94.76% of the mixtures. It detected both and localized both within ±2.5° in only 7.38%. Detection and localization measure different outcomes.

[Single-source metrics](results/kerberos_sdr/test_metrics.csv) · [Holdouts](results/kerberos_sdr/holdout_summary.csv) · [Mixture scores](results/multi_source/metrics.csv) · [Noise sweep](results/noise_analysis/summary.csv)

## 5. Multi-user beam tracking

With hybrid estimates and simulated multipath, regularized zero forcing (RZF) reduced outage from 34.00% to 14.75% during one crossing. All three policies used the same angle estimates. The change comes from the transmit weights.

| Policy | Mean SINR | Outage |
| --- | ---: | ---: |
| Maximum ratio transmission | 6.64 dB | 34.00% |
| Zero forcing | 7.99 dB | 20.25% |
| Regularized zero forcing | 8.17 dB | 14.75% |

[All 18 crossing conditions](results/beam_tracking/crossing.csv) · [Simulation code](src/beamforming/trial.mjs)

## 6. Interactive demo

Use Python 3.10+ and a browser with WebGL. Keep the full checkout together. Python serves the model, JavaScript modules and bundled Three.js locally.

```sh
python demo/app.py --check
python demo/app.py
```

Open [localhost:8010](http://127.0.0.1:8010/). On Windows, `demo/start.cmd` also starts the server.

- **Experiment** replays receivers 98924, 103273 and 120782 at 0 dB. Select Phone 3, toggle multipath and compare the three estimated directions.
- **Live tracking** simulates up to four phones. Drag two phones toward the same bearing and watch their SINR. A link drops below 5 dB and reconnects at 6 dB. Use the crossing trial to compare precoders.

## 7. Reproduce the experiments

The demo needs no Python packages. For local CPU checks use Python 3.12 and run these commands from the repository root. The crossing check requires Node.js 20+.

```sh
python -m pip install -r requirements.txt
python tests/check_music.py data/kerberos_sdr/receiver_0207_m50.npz
python tests/check_demo.py
python tests/check_notebooks.py
node tests/check-crossing.mjs
```

The MUSIC fixture contains recorded covariance and spectrum data. All 331 peak bins should match. Run `python src/evaluation/score.py` to regenerate the two-source metrics.

### Colab notebooks

Use the standard Colab Python runtime with Google Drive mounted. Select a GPU for neural training. Download the [DeepAoANet recordings](https://aston.app.box.com/v/deepaoanet-zdai) to `MyDrive/DeepAoANet/Archive.zip` or extract the five `data_*` directories under `MyDrive/Beam_Tracking/`. The introductory viewers use extracted recordings. Steps 01–04 share `Beam_Tracking/project_runs/figure9_reconstruction_v1/`. Use a separate run directory consistently for fresh training.

| Notebook | Purpose |
| --- | --- |
| [00a · Angle comparison](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/00a_compare_angles.ipynb) | Compare the first active frames at 0° and 30° in data_0107 |
| [00b · Signal viewer](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/00b_signal_viewer.ipynb) | Inspect IQ signals across four channels |
| [01 · Signal acquisition](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/01_signal_acquisition.ipynb) | Read ROS bags, split frames and calculate MUSIC |
| [02 · Dataset preparation](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/02_dataset_preparation.ipynb) | Generate two-source mixtures |
| [03 · DeepAoANet training](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/03_deepaoanet_training.ipynb) | Train FC and CNN and export checkpoints |
| [04 · SVR baseline](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/04_svr_baseline.ipynb) | Compare four estimators |
| [05a · Noise replay](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/05a_noise_replay.ipynb) | Replay a recording using the saved FC |
| [05b · Noise sweep](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/05b_noise_analysis.ipynb) | Evaluate sensitivity to noise |
| [06 · Campus adaptation](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/06_deepmimo_adaptation.ipynb) | Train and compare campus estimators |
| [07 · Holdout verification](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/notebooks/07_model_evaluation.ipynb) | Verify MUSIC and rebuild the holdout table |

**Step 06** uses the FC checkpoint and scaler from step 03. Under `MyDrive/Beam_Tracking/deepmimo/`, extract [DeepMIMO](https://www.deepmimo.net/) scenario `asu_campus_3p5` into `scenarios/asu_campus_3p5/` and copy [paired_predictions.csv](data/deepmimo/paired_predictions.csv) into `multipath_benchmark_v1/`. Use the MATLAB files for TX set 1, TX 0 and RX set 0.

**Step 07** requires separate holdout predictions. From a cloned checkout in a Colab shell with Keras 3, TensorFlow and scikit-learn, run the following after step 03.

```sh
RUNS=/content/drive/MyDrive/Beam_Tracking/project_runs
python src/deepaoanet/run.py "$RUNS/figure9_reconstruction_v1" "$RUNS/fc_recording_holdout_v1"
```

## 8. Repository structure

| Directory | Contents |
| --- | --- |
| [notebooks](notebooks/) | Colab experiments and recording viewers |
| [src](src/) | MUSIC, DeepAoANet, hybrid inference, precoding and scoring |
| [data](data/) | Receiver fixture and campus reference predictions |
| [models](models/) | Campus inference weights, scaling and preprocessing parameters |
| [results](results/) | Metrics, predictions and experimental figures |
| [demo](demo/) | Local server, replay inputs and 3D interface |
| [tests](tests/) | Numerical, HTTP, notebook and crossing checks |
| [assets](assets/figures/) | Figures used above |

## 9. Limitations

The linear array estimates one direction cosine. The displayed elevation uses known geometry. The effective spacing of 0.579072 wavelengths reproduces the saved receiver spectrum, but the original physical calibration remains unconfirmed. The campus benchmark uses ray-traced channels, while live motion and interference use a simplified simulator. Neither measures field performance of a physical downlink.

## 10. References

- Z. Dai et al. [DeepAoANet: Learning Angle of Arrival From Software Defined Radios With Deep Neural Networks](https://doi.org/10.1109/ACCESS.2021.3140146), IEEE Access, 2022. [Original code and recordings](https://github.com/zdai257/DeepAOANet)
- [DeepMIMO](https://www.deepmimo.net/) · ASU campus propagation data
- [Three.js](https://threejs.org/) · [Bundled license](demo/static/vendor/THREE-LICENSE.txt)

## 11. Authors

**Ayoub Briouel** and **Hind Oufqir** jointly conducted this project at the Faculty of Sciences of Tétouan, Abdelmalek Essaâdi University.
