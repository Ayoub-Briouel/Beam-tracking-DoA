# Beam Tracking — Estimating Angle of Arrival with DeepAoANet

I used recordings from a four-antenna KerberosSDR receiver to answer a question from the DeepAoANet paper: how accurately can we estimate the direction of a single LoRa transmitter? I rebuilt the comparison in Figure 9 and tested four methods on the same signals.

The recordings and original algorithms come from Dai et al. My contribution was reconstructing the benchmark in Colab, checking the data split, and investigating where my results differed from the paper. [Paper](https://doi.org/10.1109/ACCESS.2021.3140146) · [Authors’ code](https://github.com/zdai257/DeepAoANet)

## 1. Experiment

I started with 75 ROS bag recordings from five sessions. Each frame contains complex samples from four antenna channels. I used their covariance to capture how the signals vary together across antennas, then compared two neural networks, support vector regression (SVR), and MUSIC. Each method produced an angle in degrees.

## 2. Results

![Angle estimation errors for four methods and FC accuracy at five angular offsets](figure9/reports/figure9_reconstruction_and_offset_accuracy.png)

The fully connected network (FC) had the lowest mean absolute error at **3.42°**, followed by CNN at **4.12°**, SVR at **4.56°**, and MUSIC at **32.60°**. The paper reports roughly 80% of neural-network estimates within 2.5°. My FC model reached **47.69%** across all 6,245 test examples. The right panel shows where it struggled most: adding a synthetic shift of four degrees in either direction brought accuracy down to about 20%. [Full results](figure9/reports/Figure9_results.md)

## 3. Run the experiment

The four Colab notebooks are in run order. The setup guide covers the dataset, Drive paths, checkpoints, and expected output from each step. [Colab setup and notebooks](figure9/README.md)
