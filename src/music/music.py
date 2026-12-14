"""Single-source MUSIC for the four-channel linear receiver."""
import numpy as np

GRID = np.arange(-90, 91)
# Effective d/lambda inferred from the recorded spectra.
RECEIVER_SPACING = 0.579072


def covariance(iq):
    """Uncentered sample covariance for an (antennas, snapshots) IQ matrix."""
    x = np.asarray(iq, dtype=np.complex128)
    if x.ndim != 2 or x.shape[0] != 4 or x.shape[1] == 0:
        raise ValueError("Expected four antenna rows and at least one snapshot")
    return x @ x.conj().T / x.shape[1]


def spectrum(r, spacing=RECEIVER_SPACING):
    """One known source. Positive broadside angles give increasing channel phase."""
    r = np.asarray(r)
    if r.shape != (4, 4) or not np.isfinite(r).all():
        raise ValueError("Expected one finite four-channel covariance matrix")
    noise = np.linalg.eigh(r)[1][:, :3]
    phase = 2j * np.pi * spacing * np.arange(4)[:, None] * np.sin(np.deg2rad(GRID))
    power = (abs(noise.conj().T @ np.exp(phase)) ** 2).sum(axis=0)
    return 1 / np.maximum(power, np.finfo(float).eps)


def estimate(iq, spacing=RECEIVER_SPACING):
    return int(GRID[np.argmax(spectrum(covariance(iq), spacing))])
