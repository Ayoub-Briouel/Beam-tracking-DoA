# Run the Figure 9 experiment in Colab

## 1. Put the recordings in Google Drive

Download the authors’ archive and save it as `My Drive/DeepAoANet/Archive.zip`. The notebooks read one ROS bag at a time. If you already extracted the archive, put the five `data_*` folders directly under `My Drive/Beam_Tracking/`. When reading from the ZIP, Colab needs temporary disk space for one decompressed bag. [Download the dataset](https://aston.app.box.com/v/deepaoanet-zdai)

## 2. Run the notebooks in order

Open each notebook in Google Colab and run all cells. CPU works for the data preparation and SVR steps. Use a GPU for training the neural networks.

| Notebook | What it does | Check at the end |
| --- | --- | --- |
| [1. Prepare single-source data](notebooks/Figure9_step1.ipynb) · [Open in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/figure9/notebooks/Figure9_step1.ipynb) | Read 75 recordings, split the frames, apply five angular offsets, and run MUSIC. | 1,249 test frames produce 6,245 examples. |
| [2. Build two-source mixtures](notebooks/Figure9_step2_mixtures.ipynb) · [Open in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/figure9/notebooks/Figure9_step2_mixtures.ipynb) | Mix pairs of IQ signals and check which split each parent frame came from. | 12,600 training mixtures and 6,300 validation mixtures. |
| [3. Train FC and CNN](notebooks/Figure9_step3_fc_cnn.ipynb) · [Open in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/figure9/notebooks/Figure9_step3_fc_cnn.ipynb) | Train each model for 40 epochs, change the loss weights, and train for 10 more. | Both models produce predictions for the same single-source test examples. |
| [4. Fit SVR and compare](notebooks/Figure9_step4_SVR.ipynb) · [Open in Colab](https://colab.research.google.com/github/Ayoub-Briouel/Beam-tracking-DoA/blob/main/figure9/notebooks/Figure9_step4_SVR.ipynb) | Fit SVR on 36,160 single-source training examples and match predictions by recording, frame, and angle offset. | A four-method error plot, predictions CSV, and metrics CSV. |

## 3. Find the outputs

All four notebooks use `My Drive/Beam_Tracking/project_runs/figure9_reconstruction_v1/`. The final table and predictions are in its `four_method_v1/` folder. Steps 1–3 reuse saved checkpoints after an interruption. For a fresh experiment, choose a new run folder consistently in all four notebooks.

The data preparation cells install rosbags 0.11.11. The remaining steps use NumPy, pandas, Matplotlib, scikit-learn, and Keras in Colab. Training results can vary with the runtime and hardware. [Metrics from my run](reports/test_metrics.csv) · [Results and limitations](reports/Figure9_results.md)
