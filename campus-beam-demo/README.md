# Campus Beam Lab

An offline, presentation-focused 3D demonstration connecting saved MUSIC, normalized DeepAoANet FC and hybrid direction estimates to transmit steering. Three fixed ASU Campus receiver positions are represented by clickable phones.

## Run

Double-click `start.cmd`, or open PowerShell in this folder and run:

```powershell
python app.py
```

Open http://127.0.0.1:8010. Keep the terminal open. Ctrl+C stops the server. Python 3.10 or newer is sufficient; no pip/npm installation is needed. Three.js r169 and its MIT license are bundled locally. The server binds only to localhost. Use `python app.py --port 8011` if 8010 is occupied.

## Present

### Live tracking

Choose **Live tracking** to add and drag up to four independent phones. Within the ±65° service sector, each beam drops below 5 dB SINR and reacquires at 6 dB. Probe estimates continue while disconnected. The contour shows the ideal aligned direct-path 5 dB limit. The simulated budget uses 19 dBm per independent pilot, 2 dB system loss, 0 dBi receiver gain, free-space loss at 1 m plus 27 log10(distance in metres), panel attenuation min(30, 12 × (bearing/120°)²) dB and coherent array gain |aᴴh|²/4. Thermal noise at −174 dBm/Hz over 20 MHz with a 7 dB noise figure gives approximately −94 dBm. These are illustrative parameters. Each viable beam occupies the same time and frequency resource. For receiver i the simulator evaluates each beam j through channel i and sums interfering powers in milliwatts. SINR = Pii / (noise + sum of Pij for j ≠ i). An in-sector stream with SNR ≥ 5 dB remains scheduled even when interference prevents decoding. Its beam turns orange and continues to interfere, avoiding oscillation between simultaneous drop and recovery. Unscheduled streams contribute no interference. There is no power sharing, interference cancellation or adaptive scheduling.

Move Phone 2 toward Phone 1’s bearing, then move it away. Compare SNR with SINR and watch the strongest interferer. Similar directions can cause interference even when the phones are at different ranges.

Clicking or beginning a drag selects the phone. Only that phone's status, steering angle, error, pointing gain loss, and distance appear in the side panel. Labels are translucent and placed below the phones, with a connection dot and a stronger ring around the selection. Focus a label and use arrow keys for 5 m movement, or Shift+arrow for 25 m. Add phone is disabled at four; Remove selected can empty the scene; Reset restores two phones. Mode changes preserve each mode's phone selection and live positions.

Live tracking computes a separate four-element response per phone. Multipath adds a coherent echo at +14° with amplitude 0.48 and a reproducible phase varying with range and bearing. The stationary population covariance gives one signal eigenvector and eight identical centered FC windows. This is a synthetic moving channel. Experiment uses the saved DeepMIMO data. MUSIC scans ±50° in 1° steps. The FC model and 100 hybrid correction trees run locally from model.json and weights.bin exported by the Colab notebook (normalization_20261213_145820 and hybrid_20261213_150321). The dashed reference uses the true position. For display the estimated lateral displacement is bounded by the ground radius at the known height. The gain calculation uses the estimated direction cosine. Positions outside ±50° exceed the training domain.

1. Start with Phone 1, MUSIC, Direct only. Point out the reference direction and beam slice.
2. Select Multipath. MUSIC moves from 12° to 16°. The 4.21° error exceeds the 2.5° criterion, while the broad four-element beam still retains substantial directional gain.
3. Switch between MUSIC, DeepAoANet and Hybrid on the same receiver. The default is Phone 1 in multipath. The three estimates come from hybrid_20261213_150321/paired.csv, exported to data/hybrid_demo.csv at 0 dB with seed 20261201. The archived spectrum is a separate reference with a verified matching peak.
4. Select Phone 2 or Phone 3 and compare all three methods across both channels. For Phone 3 (120782), the MUSIC peak moves from −37° to −34° while the reference stays at −37.41°.

Phone buttons and phone labels are keyboard accessible. The camera is fixed to keep the scene framed. The spectrum and metrics also work if WebGL is unavailable. The expandable details contain the calculated transmit pattern and experimental scope.

## Scientific model

The benchmark uses a four-element horizontal ULA, spacing 0.579072 wavelengths, broadside global azimuth −179.33458°, and 3.5 GHz. It differs from the previous 4×4 demonstration. An equivalent array angle theta denotes the arcsine of direction projected onto the element axis. It is not a full azimuth/elevation estimate.

For a(theta)[n] = exp(j 2 pi d n sin(theta)), the selected estimator sets steering weights a(theta_hat)/sqrt(N). Under the array-response inner-product convention the retained directional gain is |a(theta_hat)^H a(theta_ref)|²/N². The matching transmit excitation uses the conjugate phase for an outward propagation convention. `weights_phase_deg` uses the receive steering-vector convention. Gain loss = −10 log10(retained gain).

This is a newly calculated ideal array-factor pointing metric, relative to ideal steering toward the direct-path reference. It excludes path loss, element patterns, link budget, and coherent multipath received power. The saved channel condition changes the estimator output. The app does not claim to simulate a complete downlink or execute new neural-network inference.

The translucent 3D sector displays the main-lobe half-power slice at the receiver's known geometric elevation. A ULA has elevation and front/back ambiguities; this slice is an explanatory choice. The full equivalent-angle pattern is available in details, including secondary lobes. Buildings and user motion are not modeled. Actual receiver coordinates set the horizontal layout; scene heights are exaggerated ×4 and handset/antenna icons are enlarged. Beam extent is illustrative, not RF range. A beam overlap is not an independent guarantee of communication success.

At each startup, coordinate-derived reference angles are checked within 0.002°, and all six displayed MUSIC spectrum peaks must match the saved predictions. The app uses the 20261201 noise draw at 0 dB. Phones 1, 2 and 3 represent receivers 98924, 103273 and 120782 respectively.

## Sources and reproducibility

The mast, weatherproof horizontal radome, brackets, feeder cables, equipment cabinet, and phones are locally modeled 3D geometry. [Outdoor sector antenna references](https://www.trelink.com/sector-panel-antennas/) informed the hardware appearance. The housing is illustrative and does not change the four-element ULA calculation. The beam's soft glow and vertical envelope thickness are illustrative; its horizontal aperture follows the calculated half-power sector at known elevation. No remote images or assets are required at runtime.

- `data/music_demo_receivers.csv`, `data/music_demo_spectra.csv`, `data/paired_predictions.csv` were retrieved from [Drive multipath_benchmark_v1](https://drive.google.com/drive/folders/1Cx-yi4HPbWMCDUGadu3WzxZioQGGmaLq).
- Coordinates were extracted from the local DeepMIMO `asu_campus_3p5` files `tx_pos_t001_tx000_r000.mat` and `rx_pos_t001_tx000_r000.mat` using zero-based receiver indices.
- Array parameters and angle convention come from the [campus benchmark report](https://github.com/Ayoub-Briouel/Beam-tracking-DoA/blob/main/deepmimo/README.md). Spacing and broadside are recorded at that report's published precision.
- Rendering library: [Three.js](https://threejs.org), version 0.169.0, MIT license in `static/vendor/THREE-LICENSE.txt`.

Run `python app.py --check` to verify coordinates, saved peaks, all eighteen combinations, ideal steering gain, and the analytic first array null. To refresh the dataset, replace the CSVs with complete matching exports and rerun the check before presenting.
