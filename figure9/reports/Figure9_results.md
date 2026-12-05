# Reconstruction of Figure 9

Both neural networks estimated single-source angles more accurately than MUSIC. DeepAoANet-FC had the lowest mean absolute error, 3.42°. The published neural networks placed approximately 80% of estimates within 2.5°. In my run, 47.69% of FC estimates and 38.99% of CNN estimates fell within that range. [Dai et al., Figure 9](https://doi.org/10.1109/ACCESS.2021.3140146)

## Test results

| Method | Mean absolute error | 80th-percentile absolute error | Estimates within 2.5° |
|---|---:|---:|---:|
| FC | 3.42° | 4.64° | 47.69% |
| CNN | 4.12° | 6.32° | 38.99% |
| SVR | 4.56° | 6.63° | 38.67% |
| MUSIC | 32.60° | 51.00° | 5.59% |

I evaluated all four methods on 1,249 measured test frames, each at five angular offsets, for a total of 6,245 single-source examples. All variants of a frame belonged to one split. Training and test frames came from the same recordings.

## Effect of the synthetic shift

FC accuracy within 2.5° reached 82.71% on the zero-offset subset and fell to 20.34% at −4° and 19.62% at +4°. Reusing each frame’s zero-offset prediction at all five offsets yielded 46.76% overall accuracy. Allowing the prediction to change with the synthetic shift brought 98 examples within tolerance and pushed 40 outside, a net gain of 58 examples.

## Comparison limits

The networks trained on 36,160 single-source examples and 12,600 two-source mixtures. I approximated 0 dB by matching injected noise power to recorded IQ power, which includes ambient noise. The authors’ exact split and noise calibration were unavailable. I could measure how much accuracy changed with the angular offset, but the available data leave the cause of the gap with the paper open.

![Single-source error distributions and FC accuracy by angular offset](figure9_reconstruction_and_offset_accuracy.png)

**Figure.** Left, cumulative fraction of test examples within each absolute angle error threshold. Right, FC accuracy within 2.5° at each synthetic angular offset, evaluated on the same 1,249 parent frames per offset.

[Full metrics (CSV)](test_metrics.csv) · [Download the figure (PDF)](figure9_reconstruction_and_offset_accuracy.pdf) · [Colab guide](../README.md)

## Generalization to unseen recordings and sessions

How much does FC accuracy depend on which recordings it sees during training? I compared predictions on the same 1,249 single-source frames at zero angular offset, spanning 75 recordings across five sessions. Each recording covers one nominal angle in one session.

| Evaluation condition | Frames within 2.5° | Frame accuracy | Mean absolute error |
|---|---:|---:|---:|
| FC, familiar recording | 1,033 / 1,249 | 82.71% | 2.13° |
| FC, unseen recording | 155 / 1,249 | 12.41% | 19.86° |
| FC, unseen session | 100 / 1,249 | 8.01% | 39.07° |
| MUSIC | 60 / 1,249 | 4.80% | 32.12° |

Accuracy counts each test frame once. Mean absolute error gives each of the five sessions equal weight.

![Cumulative fraction of the 1,249 zero-offset test frames within each angle error threshold for FC and MUSIC](matched_error_cdf.png)

The vertical line marks the 2.5° threshold used in the table.

In the familiar-recording condition, FC trained on other frames from the same recordings. For the recording holdout, each fold excluded three complete recordings per session, including mixtures derived from those recordings. FC could still learn from other angles in the same session and from recordings of the target angle in other sessions. For the session holdout, the entire target session was excluded.

Holding out the recording increased FC error on all 75 recordings. FC still had lower mean absolute error than MUSIC on 53 of those 75. A separate training-size control replaced other-session training frames with target-session frames at matching angles. Across the five sessions, this reduced FC error from 39.07° to 1.92° on the same test frames.

The Figure 9 reconstruction above includes five offsets per measured frame and gives 47.69% FC accuracy within 2.5° across 6,245 examples. The 82.71% result describes only the zero-offset subset from familiar recordings. The holdouts measure how accuracy changes when training and test data come from different recordings or sessions.

[Threshold results (CSV)](holdout_summary.csv) · [Training-size control (CSV)](training_size_control.csv) · [Reproduce the holdout analysis](../holdouts/README.md)

## Sensitivity to added noise

How much does the frozen FC model depend on the noise level it saw during training? I replayed 1,249 zero-offset frames from 75 familiar recordings. For each frame I drew complex noise three times and scaled each draw to seven power ratios. FC and MUSIC received identical IQ at each setting. The horizontal axis measures recorded IQ power divided by injected noise power. The recordings already include ambient noise, so their absolute signal-to-noise ratio is unknown.

![FC and MUSIC mean absolute error across seven levels of injected noise](noise_sweep/noise_sweep.png)

At the 0 dB training setting, FC averaged 2.09° absolute error and placed 82.36% of estimates within 2.5° across the three draws. The original draw reproduced the saved baseline on all 1,249 frames. At +5 dB, where the injected noise had about one-third as much power, FC error rose to 51.74°. MUSIC averaged 32.46° to 32.63° across the seven settings. FC had lower average error only at 0 dB.

![Median FC angle at each nominal bearing and average errors for three noise draws](noise_sweep/fc_noise_diagnostic.png)

At +30 dB the median FC prediction was +73.76°, close to the +74° output limit, and 87.64% of predictions were at or above +70°. At −10 dB the median shifted to −41.03°. The three draws gave similar mean errors at every level. These measurements describe a frozen model on familiar recordings; they leave the feature-level cause of saturation open.

[Full metrics](noise_sweep/summary.csv) · [Results by seed](noise_sweep/by_seed.csv) · [Sweep configuration](noise_sweep/config.json) · [Run the sweep](../notebooks/Noise_sweep.ipynb)
