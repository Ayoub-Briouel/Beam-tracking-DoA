# Reproduce the FC holdouts

Run these commands from the repository root. The published comparison uses 1,249 zero-offset single-source frames. The same frame IDs appear in every condition. Zero offset still includes injected noise.

## Quick CPU check

The verification and reporting tools were tested with Python 3.12 and the versions below.

```sh
python -m pip install -r figure9/verification/requirements-cpu.txt
python figure9/verification/check_music.py figure9/verification/receiver_0207_m50.npz
```

The input is four synchronized antenna rows. For one known source, MUSIC forms the uncentered covariance and uses the three eigenvectors with the smallest eigenvalues. The scan covers −90° through +90° in 1° steps, with broadside at zero and positive phase progression for positive angles. Averaging the eight equal-window covariances in Step 1 gives the whole-frame covariance. The receiver-matched effective spacing is 0.579072 wavelengths. Its value came from a recorded spectrum. The physical spacing and sign used for the article’s Figure 9 remain unconfirmed.

The synthetic check generates path differences from element positions and a direction vector, adds complex noise at 40 dB, and checks ±30°, broadside, and reversed channel order. At spacings above half a wavelength some endfire bearings can be ambiguous. The included NPZ stores the covariance and spectrum arrays exported from the authors’ `data_0207/deg_m50.bag`. Expect 331/331 peak-bin matches. This verifies receiver agreement on one bag and synthetic angle recovery under the specified array model.

## Regenerate the figure from the completed Colab run

In a mounted Colab runtime, run the following in a shell cell with `%%bash`. Set the working directory to the cloned repo. On a local computer, replace the Drive path with the directory containing your saved predictions.

```sh
RUNS=/content/drive/MyDrive/Beam_Tracking/project_runs
python figure9/holdouts/report.py "$RUNS/fc_recording_holdout_v1/all_paired_predictions.csv" "$RUNS/core_report_check"
```

This writes the table, PNG and PDF. Compare the rounded table with [the published CSV](../reports/holdout_summary.csv). Expected hit counts at 2.5° are 1,033, 155, 100 and 60. The accuracy denominator is 1,249. MAE is averaged over frames in each session and then equally across sessions. The saved per-frame file is a Drive run artifact. The full empirical curves require those per-frame values.

## Train again or resume

Run [Figure 9 steps 1–3](../README.md) first. Point the command at the resulting manifest, per-recording NPZs, original FC predictions and two-source mixture NPZs. Use Colab with Keras 3, TensorFlow and scikit-learn for a full fit. The original runs used the Colab runtime; a complete historical version lock was unavailable. For a local CPU smoke test the FC training path was also exercised with Keras 3.11.3, JAX CPU 0.7.2 and scikit-learn 1.8.0.

```sh
RUNS=/content/drive/MyDrive/Beam_Tracking/project_runs
BASE="$RUNS/figure9_reconstruction_v1"
OUT="$RUNS/fc_core_rerun_v1"
python figure9/holdouts/run.py "$BASE" "$OUT"
python figure9/holdouts/report.py "$OUT/all_paired_predictions.csv" "$OUT/report"
```

The consolidated runner follows the three completed five-fold protocols. In session holdouts all recordings from one session are withheld. In recording holdouts three bags per session are withheld with each angle retained in four other sessions. Both mixture parents must belong to the allowed training or validation recordings. In the size control, target-session training parents replace the same number of other-session parents at matching angles. Mixtures and validation membership match the corresponding session holdout. Every model is scored on the original zero-offset test rows for its fold. The control also writes its predictions as `control_deg` in the combined CSV.

Each model has a dedicated checkpoint folder under `OUT/{session,recording,control}/`. Rerun the same command after interruption. Keep an output directory paired with one version of the inputs; use a new one after changing the split or features. Original single-session checkpoints in Drive are under `fc_holdout_XXXX_v1/`, control checkpoints under `fc_training_size_control_v1/data_XXXX/`, and recording holdouts under `fc_recording_holdout_v1/fold_N/`. The consolidated runner creates its own directory structure. Fresh training can give different results across backends and hardware.

To run inference for one recording using its saved features and one checkpoint:

```sh
python figure9/holdouts/predict.py "$OUT/session/data_1607" "$BASE/data_1607_deg_0.bag.npz" predictions.csv
```

The scorer uses angle head 1 on the known single-source benchmark. The inference CSV also includes the two-source probability and second angle.

For the completed Drive run, this single CPU cell clones the repository, checks MUSIC, regenerates the CDF and verifies the rounded results against the published rows. [Open the final check in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/figure9/notebooks/Verify_final_report.ipynb)
