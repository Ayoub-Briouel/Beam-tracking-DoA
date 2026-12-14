"""Run on CPU. Optionally pass the exported receiver diagnostic NPZ."""
import argparse
from pathlib import Path
import numpy as np
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.music.music import covariance, estimate, spectrum

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receiver_export", nargs="?", type=Path)
    args = parser.parse_args()
    rng = np.random.default_rng(20261201)
    # Independent fixture: path difference = x dot arrival-direction vector.
    # Wavelength is one unit. Angles chosen inside the unambiguous central region.
    for spacing in (0.5, 0.579072):
        positions = np.column_stack([spacing * np.arange(4), np.zeros(4)])
        for angle in (-30, 0, 30):
            direction = [np.cos(np.deg2rad(90-angle)), np.sin(np.deg2rad(90-angle))]
            wave = np.exp(1j * rng.uniform(-np.pi, np.pi, 4096))
            clean = np.exp(2j*np.pi*(positions @ direction))[:, None] * wave
            noise = (rng.standard_normal(clean.shape) + 1j*rng.standard_normal(clean.shape))
            x = clean + noise / np.sqrt(2e4)
            r = covariance(x)
            np.testing.assert_allclose(r, r.conj().T, atol=1e-12)
            assert np.linalg.eigvalsh(r).min() >= -1e-12
            assert estimate(x, spacing) == angle
            assert estimate(x[::-1], spacing) == -angle
            print(f"d/lambda={spacing:g}  input={angle:+d}°  recovered={angle:+d}°")
    if args.receiver_export:
        with np.load(args.receiver_export, allow_pickle=False) as d:
            parts = d["covariance_parts"].astype(float)
            recorded = d["receiver_spectra"]
        calculated = np.stack([spectrum(r) for r in parts[..., 0] + 1j*parts[..., 1]])
        assert calculated.shape == recorded.shape
        np.testing.assert_array_equal(calculated.argmax(1), recorded.argmax(1))
        print(f"Receiver peaks matched on {len(recorded)} frames; maximum bin difference "
              f"{abs(calculated-recorded).max():.3g}")

if __name__ == "__main__":
    main()
