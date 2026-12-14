"""Run with Python 3 from any folder. Input and output live in results/multi_source."""
import csv
from pathlib import Path

folder = Path(__file__).resolve().parents[2] / "results" / "multi_source"
with (folder / "mixture_predictions.csv").open() as f:
    rows = list(csv.DictReader(f))
assert len(rows) == len({(r["session_pair"], r["mixture_index"]) for r in rows}) == 6300

summary = []
for model in ["FC", "CNN"]:
    hits = [0, 0, 0]
    within_ten = 0
    total_error = 0.0
    for r in rows:
        truth = sorted(float(r[f"angle{i}"]) for i in (1, 2))
        pred = sorted(float(r[f"{model}_angle{i}_deg"]) for i in (1, 2))
        errors = [abs(p - y) for p, y in zip(pred, truth)]
        total_error += sum(errors)
        if float(r[f"{model}_p_two"]) >= 0.5:
            hits[sum(e <= 2.5 for e in errors)] += 1
            within_ten += max(errors) <= 10
    summary.append(dict(model=model, mixtures=len(rows), detected_two=sum(hits),
                        neither_within_2p5=hits[0], one_within_2p5=hits[1],
                        both_within_2p5=hits[2], recall_pct=100*sum(hits)/len(rows),
                        end_to_end_2p5_pct=100*hits[2]/len(rows),
                        end_to_end_10_pct=100*within_ten/len(rows),
                        mae_deg=total_error/(2*len(rows))))
with (folder / "metrics.csv").open("w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=summary[0].keys())
    writer.writeheader()
    writer.writerows(summary)
