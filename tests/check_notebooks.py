"""Offline notebook checks. Exercise numerical cells without mounting Drive or training."""
import ast
import hashlib
import json
import re
from pathlib import Path
from types import SimpleNamespace

import numpy as np

root = Path(__file__).resolve().parents[1]
readme = (root / "README.md").read_text(encoding="utf8")
for link in re.findall(r"\]\(([^)]+)\)", readme):
    if link.startswith(("https:", "http:", "#")):
        continue
    assert (root / link).exists(), link

functions = {}
count = 0
for path in sorted((root / "notebooks").glob("*.ipynb")):
    assert "blob/main/notebooks/" + path.name in readme
    notebook = json.loads(path.read_text(encoding="utf8"))
    assert notebook["nbformat"] == 4 and notebook["cells"]
    for cell in notebook["cells"]:
        source = "".join(cell["source"])
        if cell["cell_type"] != "code":
            continue
        # Colab's %pip directive is the only non-Python syntax in this collection.
        tree = ast.parse(re.sub(r"(?m)^%pip .*", "pass", source))
        compile(tree, str(path), "exec")
        count += 1
        for node in tree.body:
            if isinstance(node, ast.FunctionDef):
                functions[path.name.split("_")[0], node.name] = node
        if path.name.startswith("07_"):
            for node in ast.walk(tree):
                if isinstance(node, ast.Constant) and isinstance(node.value, str):
                    if node.value.startswith(("src/", "tests/", "data/", "results/")):
                        assert (root / node.value).is_file(), node.value


def load(step, name, **context):
    node = functions[step, name]
    env = dict(np=np, hashlib=hashlib, **context)
    exec(compile(ast.Module(body=[node], type_ignores=[]), step, "exec"), env)
    return env[name]


grid = np.arange(-90, 91)
steering = load("06", "steering", d=0.579072)(np.sin(np.deg2rad(grid))).T
extract = load("01", "features_and_music", grid=grid, steering=steering)
pack = load("06", "pack")
normalize = load("06", "spatial_norm")
for angle in (-30, 0, 30):
    iq = np.repeat(steering[:, [90 + angle]], 32768, axis=1)
    features, peak = extract(iq)
    assert peak == angle and features.shape == (128,)
    cov = np.tile(iq[:, :1] @ iq[:, :1].conj().T, (1, 8, 1, 1))
    np.testing.assert_allclose(pack(cov)[0], features, atol=1e-6)
    np.testing.assert_allclose(normalize(pack(cov)), normalize(pack(cov + np.eye(4))), atol=1e-6)

rng = load("02", "rng_for")
np.testing.assert_equal(rng(3).random(10), rng(3).random(10))
targets = load("03", "targets", Y={"test": np.array([[1, -74, 74]])})
np.testing.assert_equal(np.array(targets("test")).ravel(), [1, 0, 1])
correct = load("06", "correct")
np.testing.assert_equal(correct(SimpleNamespace(predict=lambda f: f[:, 0]), np.array([[40], [-40]]), .5), [50, -50])
print(f"PASS: {count} code cells compiled, links checked and numerical examples verified")
