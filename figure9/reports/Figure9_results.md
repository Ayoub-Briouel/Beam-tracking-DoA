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
