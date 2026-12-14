"""Offline campus beam tracking. Python standard library only."""
from __future__ import annotations

import argparse
import cmath
import csv
import json
import math
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
SEED = 20261201
RECEIVERS = (98924, 103273, 120782)


def read_csv(name):
    with (DATA / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def array_power(reference_deg, estimate_deg, count, spacing):
    """Normalized |a(estimate)^H a(reference)|^2 / N^2, isotropic ULA."""
    difference = math.sin(math.radians(reference_deg)) - math.sin(math.radians(estimate_deg))
    response = sum(cmath.exp(2j * math.pi * spacing * index * difference) for index in range(count))
    return min(1.0, abs(response / count) ** 2)


def build_demo():
    geometry = json.loads((DATA / "geometry.json").read_text(encoding="utf-8"))
    predictions = read_csv("hybrid_demo.csv")
    spectra = read_csv("music_demo_spectra.csv")
    cases = {int(row["receiver_index"]): row["case"] for row in read_csv("music_demo_receivers.csv")}
    phones = []
    broadside = math.radians(geometry["broadside_global_deg"])
    count, spacing = geometry["array_elements"], geometry["spacing_wavelengths"]
    for number, receiver in enumerate(RECEIVERS, 1):
        position = geometry["receivers"][str(receiver)]
        dx, dy, dz = [value - origin for value, origin in zip(position, geometry["tx"])]
        forward = dx * math.cos(broadside) + dy * math.sin(broadside)
        lateral = -dx * math.sin(broadside) + dy * math.cos(broadside)
        distance = math.sqrt(dx * dx + dy * dy + dz * dz)
        reference = math.degrees(math.asin(lateral / distance))
        elevation = math.atan2(dz, math.hypot(dx, dy))
        phone = {"id": receiver, "name": f"Phone {number}", "case": cases[receiver],
                 "position": position, "local": [lateral, position[2], forward],
                 "distance_m": distance, "elevation_deg": math.degrees(elevation), "channels": {}}
        for channel in ("direct only", "multipath"):
            rows = [row for row in predictions if int(row["receiver"]) == receiver
                    and row["channel"] == channel.split()[0] and int(row["snr"]) == 0
                    and int(row["seed"]) == SEED]
            if len(rows) != 1:
                raise ValueError(f"Expected one prediction for {receiver}, {channel}")
            row = rows[0]
            target = float(row["truth"])
            if abs(reference - target) > 0.002:
                raise ValueError(f"Coordinate/angle disagreement at {receiver}: {reference} vs {target}")
            curve = sorted([[float(s["scan_deg"]), float(s["relative_spectrum_db"])] for s in spectra
                            if int(s["receiver_index"]) == receiver and s["channel"] == channel
                            and int(s["noise_seed"]) == SEED])
            if len(curve) != 111 or max(curve, key=lambda point: point[1])[0] != float(row["MUSIC"]):
                raise ValueError(f"Spectrum verification failed for {receiver}, {channel}")
            methods = {}
            for method, column in (("music", "MUSIC"), ("fc", "normalized"), ("hybrid", "Hybrid")):
                estimate = float(row[column])
                power = array_power(target, estimate, count, spacing)
                # A ULA estimates one direction cosine. Known geometric elevation
                # selects a front-hemisphere slice for the 3D illustration only.
                lateral_cosine = math.sin(math.radians(estimate)) / math.cos(elevation)
                if abs(lateral_cosine) > 1:
                    raise ValueError("Estimate cannot be drawn at the known elevation")
                azimuth = math.asin(lateral_cosine)
                methods[method] = {
                    "estimate_deg": estimate, "error_deg": abs(estimate - target),
                    "retained_percent": 100 * power, "loss_db": -10 * math.log10(max(power, 1e-12)),
                    "azimuth_deg": math.degrees(azimuth),
                    "weights_phase_deg": [(360 * spacing * index * math.sin(math.radians(estimate))) % 360
                                          for index in range(count)],
                    "pattern": [[angle / 2, 10 * math.log10(max(array_power(angle / 2, estimate, count, spacing), 1e-6))]
                                for angle in range(-180, 181)],
                }
            phone["channels"][channel] = {"reference_deg": target, "spectrum": curve, "methods": methods}
        phones.append(phone)
    return {"geometry": geometry, "phones": phones, "seed": SEED, "snr_db": 0}


class Handler(SimpleHTTPRequestHandler):
    demo_bytes = b""

    # Allow only the six public runtime assets outside demo/static.
    assets = {
        f"/{path}": ROOT.parent / path for path in (
            "src/beamforming/live.mjs", "src/beamforming/trial.mjs",
            "src/beamforming/precoding.mjs", "src/hybrid/estimate.mjs",
            "models/deepmimo/model.json", "models/deepmimo/weights.bin",
        )
    }
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def translate_path(self, path):
        asset = self.assets.get(path.partition("?")[0])
        return str(asset) if asset else super().translate_path(path)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/demo":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(self.demo_bytes)))
            self.end_headers()
            self.wfile.write(self.demo_bytes)
        else:
            super().do_GET()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8010)
    parser.add_argument("--check", action="store_true", help="Validate data and beam calculations, then exit")
    args = parser.parse_args()
    demo = build_demo()
    if args.check:
        count = demo["geometry"]["array_elements"]
        spacing = demo["geometry"]["spacing_wavelengths"]
        for angle in (-50, 0, 50):
            assert abs(array_power(angle, angle, count, spacing) - 1) < 1e-12
        null_angle = math.degrees(math.asin(1 / (count * spacing)))
        assert array_power(null_angle, 0, count, spacing) < 1e-20
        for phone in demo["phones"]:
            for channel, result in phone["channels"].items():
                for method, values in result["methods"].items():
                    assert all(math.isfinite(values[key]) for key in ("estimate_deg", "loss_db", "error_deg"))
                    print(f"{phone['id']} {channel:11} {method:5} error={values['error_deg']:.3f} deg "
                          f"loss={values['loss_db']:.3f} dB")
        print("PASS: coordinates, 6 spectrum peaks, 18 steering cases, ideal gain and analytic array null")
        return
    Handler.demo_bytes = json.dumps(demo, allow_nan=False).encode()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(ROOT / "static")))
    print(f"Campus Beam Lab ready at http://127.0.0.1:{args.port}  (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
