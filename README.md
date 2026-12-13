# Beam tracking with MUSIC and DeepAoANet

**Ayoub Briouel and Hind Oufqir**

We use four antenna elements to estimate the direction of a transmitter, then steer a beam and evaluate its pointing error. The project covers recorded LoRa signals, a ray-traced DeepMIMO campus benchmark, and an offline 3D demonstration.

[Run the 3D demo](campus-beam-demo/README.md) · [Campus experiments](deepmimo/adaptation/README.md) · [Colab notebook](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/deepmimo/adaptation/Campus_adaptation.ipynb) · [French progress slides](defense/progress-fr/Bilan_avancement_Ayoub_Briouel_Hind_Oufqir.pdf)

## Run the demo

From the repository root, run the following with Python 3.10 or newer.

```sh
python campus-beam-demo/app.py --check
python campus-beam-demo/app.py
```

Open [Campus Beam Lab](http://127.0.0.1:8010/) in a WebGL browser. The demo bundles Three.js and the trained inference files. On Windows you can also double-click `campus-beam-demo/start.cmd`.

- **Experiment** replays three fixed campus receivers at 0 dB. Select Phone 3 and switch from direct to multipath. MUSIC moves from −37° to −34° while the reference stays at −37.41°. Hybrid estimates −36.07° in multipath.
- **Live tracking** simulates independent pilot signals for up to four draggable phones. Press 1 for MUSIC, 2 for normalized DeepAoANet or 3 for Hybrid. The phones share one downlink channel.

## Multi-user interference and SINR

In **Live tracking**, select **MUSIC** and **Multipath**. Drag Phone 2 toward Phone 1 until both have nearly the same bearing from the antenna. Then move Phone 2 back. The selected phone shows the strongest interfering beam and the loss in signal quality.

| Browser test | Phone 1 SINR | Phone 2 SINR | Connected |
| --- | ---: | ---: | ---: |
| Starting positions | 8.9 dB | 6.7 dB | 2/2 |
| Nearly aligned (−20.5° and −18.7°) | −0.3 dB | −0.3 dB | 0/2 |
| Separated again | 9.0 dB | 6.7 dB | 2/2 |
| Phone 2 removed | 10.7 dB | — | 1/1 |

When the beams overlapped, Phone 2 received its own signal at −83.0 dBm and interference from Phone 1’s beam at −83.1 dBm. Its signal-to-noise ratio (SNR) was about 11 dB. Including interference reduced its signal-to-interference-plus-noise ratio (SINR) to **−0.3 dB**. Both links dropped below the 5 dB threshold. The orange beams continued transmitting, and the links recovered when SINR reached 6 dB.

These readings come from one [simulated drag test](campus-beam-demo/README.md#live-tracking). Exact values depend on phone positions. With one active beam, SINR equals SNR.

## Campus results with reflections

The test covers 100 held-out receiver positions, three noise draws and three SNR levels (−5, 0 and +5 dB). Each method processed the same 900 multipath observations.

| Method | Within ±2.5° | Mean absolute error | RMSE |
| --- | ---: | ---: | ---: |
| MUSIC, 1° grid | 84.11% | 1.181° | 1.580° |
| Normalized DeepAoANet FC | 74.67% | 1.956° | 2.466° |
| Hybrid | 96.11% | 0.829° | 1.193° |
| Learned correction without FC inputs | 96.11% | 0.836° | 1.189° |

The hybrid improved accuracy by 12 percentage points over grid MUSIC. Removing the neural inputs gave the same accuracy, so this experiment leaves the additional contribution of FC uncertain. [Paired predictions](deepmimo/adaptation/hybrid/paired.csv) · [Spatial uncertainty estimates](deepmimo/adaptation/hybrid/block_bootstrap.csv)

![Accuracy and angular error across three SNR levels](deepmimo/adaptation/hybrid/multipath.png)

## Original RF study

How accurately can four antennas estimate the direction of a single LoRa transmitter? I reconstructed Figure 9 of the DeepAoANet paper using the authors’ KerberosSDR recordings. The fully connected network had the lowest average error in my run: **3.42°** across 6,245 test examples.

[Run the notebooks in Colab](figure9/README.md) · [Read the results](figure9/reports/Figure9_results.md) · [Download the metrics](figure9/reports/test_metrics.csv)

## How the experiment works

1. **Recordings.** The authors captured radio signals with four antennas. I used 75 recordings from five sessions. The angle in each recording’s filename gives the direction of the transmitter.
2. **Estimation.** I split each frame into eight windows and calculated how the antenna signals varied together. I compared two neural networks, support vector regression, and the MUSIC direction-finding algorithm.
3. **Scoring.** Each method estimated an angle for the same test examples. I measured the absolute difference between that estimate and the labeled angle, in degrees.

## What I found

| Method | Mean absolute error |
| --- | ---: |
| Fully connected network (FC) | 3.42° |
| Convolutional neural network (CNN) | 4.12° |
| Support vector regression (SVR) | 4.56° |
| MUSIC | 32.60° |

![Left: fraction of test examples within each error threshold. Right: FC accuracy at each synthetic angular shift.](figure9/reports/figure9_reconstruction_and_offset_accuracy.png)

The paper reports roughly 80% of neural-network estimates within 2.5°. My FC model reached **47.69%** overall. The right panel shows why the overall number matters: FC reached 82.71% at zero angular shift and about 20% at either four-degree shift.

## Two-source evaluation

I also tested the trained networks on 6,300 synthetic mixtures made from 360 held-out frames. FC correctly detected two sources in 94.76% of mixtures. It detected two and estimated both angles within 2.5° in 7.38%. [Two-source results and scoring code](two_source/README.md)

## Repository guide

| Location | What you’ll find |
| --- | --- |
| [Colab guide](figure9/README.md) | Dataset setup, notebook order, and expected outputs |
| [Notebooks](figure9/notebooks/) | Data preparation, training, and evaluation code |
| [Reports](figure9/reports/) | Results, metrics CSV, and the figure in PNG and PDF |

The recordings and original methods come from Dai et al. I reconstructed the benchmark and checked how the synthetic angular shifts affected the estimates. [Paper](https://doi.org/10.1109/ACCESS.2021.3140146) · [Authors’ code](https://github.com/zdai257/DeepAoANet)

## Recording holdouts and defense

The independent MUSIC check runs on CPU. The holdout guide also gives commands to rebuild the FC comparisons and score a saved checkpoint. [Verification and reproduction guide](figure9/holdouts/README.md) · [Experimental status](PROJECT_PROGRESS.md) · [File map](FILE_MAP.md)

[Defense slides (PowerPoint)](defense/DeepAoANet_results.pptx) · [Offline PDF](defense/DeepAoANet_results.pdf)

## Earlier transfer test with frozen weights

FC achieved 47.69% within 2.5° on the full Figure 9 reconstruction. On matched zero-offset frames, accuracy fell from 82.71% on familiar recordings to 12.41% on unseen recordings and 8.01% on unseen sessions. The added-noise sweep also showed a sharp dependence on the training noise ratio.

In the 100-position simulated campus test at 0 dB, MUSIC reached 100% within 2.5° with a direct path and 84% with multipath. Frozen FC reached 3.0% and 6.3% respectively. Together, the measured-data and campus tests show how much this FC checkpoint’s accuracy depends on the evaluation conditions. [ASU Campus results and spectrum replay](deepmimo/README.md)
