# Beam Tracking with DeepAoANet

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

## ASU Campus and project conclusion

FC achieved 47.69% within 2.5° on the full Figure 9 reconstruction. On matched zero-offset frames, accuracy fell from 82.71% on familiar recordings to 12.41% on unseen recordings and 8.01% on unseen sessions. The added-noise sweep also showed a sharp dependence on the training noise ratio.

In the 100-position simulated campus test at 0 dB, MUSIC reached 100% within 2.5° with a direct path and 84% with multipath. Frozen FC reached 3.0% and 6.3% respectively. Together, the measured-data and campus tests show how much this FC checkpoint’s accuracy depends on the evaluation conditions. [ASU Campus results and spectrum replay](deepmimo/README.md)
