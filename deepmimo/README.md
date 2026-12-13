# DeepMIMO ASU Campus transfer

Can the DeepAoANet-FC checkpoint trained on the authors’ RF recordings estimate angles in a simulated campus channel? We compared frozen FC, with its original scaler, against one-source MUSIC on the same four-channel IQ. The campus scenario is `asu_campus_3p5` at 3.5 GHz, loaded with DeepMIMO 4.0.5. [DeepMIMO documentation](https://deepmimo.net/docs/quickstart.html)

## From the scenario to the benchmark

1. **Audit the angles.** TX set 1, transmitter index 0, and RX set 0 gave 131,931 receiver rows. The 25,998 usable line-of-sight (LoS) paths agreed with the horizontal bearing from the coordinates to within 0.00119°. The stored elevation field behaved as zenith angle. Converting it to elevation above horizontal agreed with the direct-path geometry to within 0.00054° on the benchmark positions.
2. **Check the array and the model input.** We chose a virtual broadside of −179.33458° and simulated a four-element horizontal linear array at 0.579072 wavelengths of spacing. The angle label is the arcsine of the 3D direction projected onto the element axis. MUSIC scanned −55° through +55° in 1° steps. All five noiseless test bearings passed the grid-resolution check. The model receives 128 real features from eight covariance windows of 4,096 snapshots.
3. **Run a matched benchmark.** We sampled ten LoS receivers per 10° band from −50° through +50°. Each receiver contributed one clean frame and three draws at 0 dB, with noise power equal to each channel’s total clean received IQ power. The direct-only simulation uses a unit-amplitude path. The multipath simulation coherently sums the stored paths at one frequency using their directions, relative powers, and phases. It retains the LoS angle as the target and uses one common waveform for all paths from the transmitter. Separate waveform delays are outside this narrowband model.
4. **Verify the comparison.** All 400 direct-only trials reproduced the original benchmark. The path audit exported 989 paths across the 100 receivers, with up to ten loaded paths per receiver. All 100 had additional paths and 50 had an additional path within 10 dB of LoS or stronger.

## Results on the same 100 receivers

| Condition | Channel | Trials | MUSIC MAE | Frozen FC MAE | MUSIC within 2.5° | Frozen FC within 2.5° |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Clean | Direct only | 100 | 0.261° | 56.662° | 100.0% | 3.0% |
| Clean | Multipath | 100 | 1.197° | 56.731° | 84.0% | 2.0% |
| 0 dB | Direct only | 300 | 0.261° | 36.870° | 100.0% | 3.0% |
| 0 dB | Multipath | 300 | 1.191° | 36.619° | 84.0% | 6.3% |

At 0 dB, MUSIC had a new miss at 12 of 50 receivers with a stronger additional path and 4 of 50 with weaker paths. Each affected receiver missed on all three draws. For FC, the mean multipath-minus-direct error change was +1.496° in the stronger-path group and −1.998° in the weaker-path group. These groups show an association within the sampled receivers. Path direction and relative phase also affect the combined array response.

![MUSIC spectra for three receivers before and after adding multipath](results/music_demo_spectra.png)

All six illustrated peaks reproduced the saved benchmark. The dashed line marks the LoS reference. Each curve is normalized independently. Receiver 98924 illustrates a peak shift from +12° to +16° at a reference of +11.795°. Receiver 103273 stayed within 2.5° even with an additional path only 1.57 dB below LoS.

[Paired predictions](results/paired_predictions.csv) · [Summary](results/summary.csv) · [Path-strength groups](results/paired_change_by_path_strength.csv) · [Peak checks](results/music_demo_peak_check.csv) · [Figure PDF](results/music_demo_spectra.pdf)

## Scope and subsequent experiments

This is a ray-traced, narrowband transfer test for one base station, one virtual array and an angle-balanced sample of positions with a direct path. MUSIC tracked that path well under the simulated assumptions. Frozen FC already made large errors in the direct-only case, and matching the training noise ratio recovered only part of its accuracy. These results support testing campus adaptation with a geographic holdout if the project continues into model development.

The [3D demo](../campus-beam-demo/README.md) replays all three examples with their saved spectra, reference angles and errors. The [adaptation study](adaptation/README.md) uses the same test positions with a reconstructed covariance simulator, retrained FC and learned corrections. Its matched scan spans ±50°. This page documents the earlier ±55° waveform benchmark.
