"""Rebuild FC holdout predictions from Figure 9 steps 1–3."""
import argparse
from itertools import combinations
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

SESSIONS = ["data_0107", "data_0207", "data_1407", "data_1606", "data_1607"]
KEY = ["recording", "frame", "offset_deg"]
COLUMNS = dict(session="without_deg", recording="recording_holdout_deg", control="control_deg")


def load(base):
    manifest = pd.read_csv(base / "single_source_manifest.csv")
    rows, xs = [], []
    fields = ["frame", "split", "offset_deg", "nominal_deg", "music_deg"]
    for rec, group in manifest.groupby("recording", sort=True):
        with np.load(base / (rec.replace("/", "_") + ".npz")) as d:
            tab = pd.DataFrame({key: d[key] for key in fields})
            pd.testing.assert_frame_equal(tab, group[fields].reset_index(drop=True), check_dtype=False)
            xs.append(d["X"].astype("float32"))
            rows.append(tab.assign(recording=rec, session=rec.split("/")[0]))
    tab = pd.concat(rows, ignore_index=True)
    assert not tab.duplicated(KEY).any()
    assert tab.groupby(KEY[:2]).split.nunique().eq(1).all()
    parents = tab.loc[tab.offset_deg.eq(0)].set_index(KEY[:2])
    assert parents.index.is_unique and len(tab) == 5 * len(parents)
    mixtures = []
    for left, right in combinations([s for s in SESSIONS if s != "data_1606"], 2):
        for split in ["train", "validation"]:
            with np.load(base / "two_source_v1" / f"{left}_{right}_{split}.npz") as d:
                assert d["split"].item() == split
                recs, angles = [], []
                for k, session in [("1", left), ("2", right)]:
                    rec = d["recording"+k].astype(str)
                    p = parents.reindex(pd.MultiIndex.from_arrays([rec, d["frame"+k]]))
                    assert p.split.eq(split).all() and p.session.eq(session).all()
                    recs.append(rec)
                    angles.append(p.nominal_deg.to_numpy() + d["offset"+k])
                pair = np.column_stack([d["angle1"], d["angle2"]])
                np.testing.assert_array_equal(pair, np.sort(np.column_stack(angles), axis=1))
                mixtures.append((split, *recs, d["X"], pair))
    return tab, np.concatenate(xs), mixtures


def folds(tab, mode):
    bags = tab.loc[tab.offset_deg.eq(0), ["session", "recording", "nominal_deg"]].drop_duplicates()
    angles = list(range(-70, 71, 10))
    assert len(bags) == 75 and bags.recording.is_unique
    assert set(zip(bags.session, bags.nominal_deg)) == {(s, a) for s in SESSIONS for a in angles}
    if mode == "recording":
        bag_fold = [(SESSIONS.index(s) + angles.index(a)) % 5 for s, a in zip(bags.session, bags.nominal_deg)]
        for i in range(5):
            yield str(i+1), bags.loc[np.array(bag_fold) == i, "recording"]
    else:
        for session in SESSIONS:
            yield session, bags.loc[bags.session.eq(session), "recording"]


def train_indices(tab, held, mode, number):
    eligible = tab.split.eq("train")
    if mode != "control":
        return eligible & ~tab.recording.isin(held)
    parent = tab.loc[eligible & tab.offset_deg.eq(0)]
    inside = parent.recording.isin(held)
    rng = np.random.default_rng(20261201 + number)
    remove = []
    for angle, g in parent.loc[inside].groupby("nominal_deg", sort=True):
        pool = parent.index[~inside & parent.nominal_deg.eq(angle)]
        remove.extend(rng.choice(pool, len(g), replace=False))
    selected = parent.drop(index=remove)
    pd.testing.assert_series_equal(selected.nominal_deg.value_counts().sort_index(),
                                   parent.loc[~inside].nominal_deg.value_counts().sort_index())
    ids = pd.MultiIndex.from_frame(selected[KEY[:2]])
    return eligible & pd.MultiIndex.from_frame(tab[KEY[:2]]).isin(ids)


def dataset(tab, x, mixtures, mask, split, held):
    a = tab.loc[mask, "nominal_deg"].to_numpy()
    xs = [x[mask]]
    ys = [np.column_stack([np.zeros(len(a)), a, a])]
    for label, r1, r2, mx, pair in mixtures:
        if label == split:
            keep = ~np.isin(r1, held) & ~np.isin(r2, held)
            xs.append(mx[keep])
            ys.append(np.column_stack([np.ones(keep.sum()), pair[keep]]))
    y = np.concatenate(ys).astype("float32")
    return np.concatenate(xs), [y[:, :1], (y[:, 1:2]+74)/148, (y[:, 2:3]+74)/148]


def train(xt, yt, xv, yv, folder):
    import keras
    keras.backend.clear_session()
    keras.utils.set_random_seed(20261201)
    inp = keras.Input((128,))
    h = inp
    for width in (1024, 2048, 1024, 512):
        h = keras.layers.Dense(width, activation="relu")(h)
        h = keras.layers.Dropout(.2)(h)
    model = keras.Model(inp, [keras.layers.Dense(1, activation="sigmoid", name=k)(h)
                              for k in ("two_sources", "angle1", "angle2")])
    opt = keras.optimizers.Adam(keras.optimizers.schedules.InverseTimeDecay(.001, 1, 1e-6))
    for start, end, weight in [(0, 40, .1), (40, 50, .001)]:
        ck = folder / f"FC_epoch{end}.keras"
        if ck.exists():
            model = keras.models.load_model(ck)
            opt = model.optimizer
            continue
        model.compile(optimizer=opt, loss=["binary_crossentropy", "mse", "mse"],
                      loss_weights=[weight, 1., 1.])
        model.fit(xt, yt, validation_data=(xv, yv), initial_epoch=start, epochs=end,
                  batch_size=512, verbose=2, callbacks=[
                      keras.callbacks.CSVLogger(str(folder / f"epochs_{end}.csv"), append=True),
                      keras.callbacks.BackupAndRestore(backup_dir=str(folder / f"backup_{end}"))])
        tmp = folder / "writing.keras"
        model.save(tmp)
        tmp.replace(ck)
    return model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path, help="figure9_reconstruction_v1 from Drive")
    parser.add_argument("out", type=Path, help="dedicated output directory for this dataset")
    args = parser.parse_args()
    tab, x, mixtures = load(args.base)
    mask = tab.split.eq("test") & tab.offset_deg.eq(0)
    result = tab.loc[mask, KEY+["session", "nominal_deg", "music_deg"]].copy()
    original = pd.read_csv(args.base / "fc_cnn_v1/test_predictions.csv")
    result = result.merge(original[KEY+["FC_deg"]], on=KEY, validate="one_to_one")
    result = result.rename(columns={"FC_deg":"with_deg"})
    assert len(result) == 1249
    for mode, col in COLUMNS.items():
        predictions = []
        for n, (name, held) in enumerate(folds(tab, mode), 1):
            folder = args.out / mode / name
            folder.mkdir(parents=True, exist_ok=True)
            print(f"{mode} fold {n}/5: {name}", flush=True)
            fit = train_indices(tab, held, mode, n)
            outside = ~tab.recording.isin(held)
            xt, yt = dataset(tab, x, mixtures, fit, "train", held)
            xv, yv = dataset(tab, x, mixtures, outside & tab.split.eq("validation"), "validation", held)
            print(f"train {len(xt)}; validation {len(xv)}", flush=True)
            scaler = StandardScaler().fit(xt)
            np.savez(folder / "scaler.npz", mean=scaler.mean_, scale=scaler.scale_)
            model = train(scaler.transform(xt), yt, scaler.transform(xv), yv, folder)
            test = mask & ~outside
            pred = tab.loc[test, KEY].copy()
            heads = model.predict(scaler.transform(x[test]), batch_size=512, verbose=0)
            pred[col] = heads[1].ravel()*148-74
            pred.to_csv(folder / "predictions.csv", index=False)
            predictions.append(pred)
        result = result.merge(pd.concat(predictions), on=KEY, validate="one_to_one")
        assert len(result) == 1249 and np.isfinite(result[col]).all()
    result.to_csv(args.out / "all_paired_predictions.csv", index=False)

if __name__ == "__main__":
    main()
