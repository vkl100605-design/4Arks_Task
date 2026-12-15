"""Benchmark the five classifiers on an uploaded coaching enquiry CSV."""
import argparse
import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
from catboost import CatBoostClassifier
from lightgbm import LGBMClassifier
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

from .generate import SEED
from .schema import ARTIFACTS, CATEGORIES, FEATURES, NUMERIC, load_enquiries
from .train import metrics, select_threshold


def candidates(training):
    categories = [sorted(training[key].unique()) for key in CATEGORIES]
    encoder = OneHotEncoder(categories=categories, handle_unknown="ignore", sparse_output=False)
    linear_features = ColumnTransformer([
        ("category", encoder, CATEGORIES),
        ("response", make_pipeline(FunctionTransformer(np.log1p), StandardScaler()), [NUMERIC[0]]),
        ("followups", StandardScaler(), [NUMERIC[1]]),
    ])
    yield "Logistic regression", {}, make_pipeline(linear_features, LogisticRegression(max_iter=500))

    features = ColumnTransformer([
        ("category", encoder, CATEGORIES), ("numeric", "passthrough", NUMERIC),
    ]).set_output(transform="pandas")
    constraints = (0,) * sum(map(len, categories)) + (-1, 0)
    for depth in (4, 8, 12):
        forest = RandomForestClassifier(n_estimators=200, max_depth=depth, min_samples_leaf=5,
                                        max_features=.7, monotonic_cst=constraints,
                                        n_jobs=1, random_state=SEED)
        yield "Random Forest", {"depth": depth}, make_pipeline(clone(features), forest)
    for depth in (1, 2, 3):
        xgb = XGBClassifier(n_estimators=220, max_depth=depth, learning_rate=.05,
                            min_child_weight=4, reg_lambda=3, subsample=.9,
                            monotone_constraints=constraints, tree_method="hist",
                            objective="binary:logistic", n_jobs=1, random_state=SEED)
        yield "XGBoost", {"depth": depth}, make_pipeline(clone(features), xgb)
    for depth in (2, 4, 6):
        cat = CatBoostClassifier(iterations=240, depth=depth, learning_rate=.05,
                                 cat_features=CATEGORIES, one_hot_max_size=6,
                                 monotone_constraints={NUMERIC[0]: -1}, random_seed=SEED,
                                 thread_count=1, allow_writing_files=False, verbose=False)
        yield "CatBoost", {"depth": depth}, cat
    for leaves in (3, 7, 15):
        lgb = LGBMClassifier(n_estimators=220, learning_rate=.05, num_leaves=leaves,
                             min_child_samples=20, reg_lambda=3, monotone_constraints=constraints,
                             random_state=SEED, n_jobs=1, verbosity=-1, deterministic=True,
                             force_col_wise=True)
        yield "LightGBM", {"num_leaves": leaves}, make_pipeline(clone(features), lgb)


def compare(source, output):
    frame = load_enquiries(source)
    labels = frame["outcome"].str.strip().str.lower()
    if not labels.isin(["joined", "not joined"]).all() or frame[FEATURES].isna().any().any():
        raise ValueError("The comparison requires complete features and Joined/Not joined outcomes.")
    if frame.enquiry_id.isna().any() or not frame.enquiry_id.is_unique:
        raise ValueError("Each row must have a unique enquiry ID.")
    train, hold = train_test_split(frame, test_size=.3, stratify=frame.joined, random_state=SEED)
    val, test = train_test_split(hold, test_size=.5, stratify=hold.joined, random_state=SEED)
    best = {}
    for name, settings, model in candidates(train):
        model.fit(train[FEATURES], train.joined)
        probabilities = model.predict_proba(val[FEATURES])[:, 1]
        ap = average_precision_score(val.joined, probabilities)
        if name not in best or ap > best[name][0]:
            best[name] = (ap, settings, model, probabilities)

    output.mkdir(exist_ok=True, parents=True)
    report = dict(source=source.name, sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                  features=FEATURES, seed=SEED, joined=int(frame.joined.sum()),
                  training=len(train), validation=len(val), test=len(test), full_fit=len(frame),
                  test_joined=int(test.joined.sum()), models={})
    for name, (ap, settings, model, validation_probabilities) in best.items():
        threshold = select_threshold(val.joined, validation_probabilities)
        probabilities = model.predict_proba(test[FEATURES])[:, 1]
        result = metrics(test.joined, probabilities, threshold)
        tn, fp, fn, tp = confusion_matrix(test.joined, probabilities >= threshold, labels=[0, 1]).ravel()
        result.update(roc_auc=float(roc_auc_score(test.joined, probabilities)),
                      true_positive=int(tp), false_positive=int(fp), true_negative=int(tn), false_negative=int(fn))
        fitted = (CatBoostClassifier(**model.get_params()) if isinstance(model, CatBoostClassifier)
                  else clone(model)).fit(frame[FEATURES], frame.joined)
        filename = name.lower().replace(" ", "_") + ".joblib"
        joblib.dump(fitted, output / filename, compress=3)
        restored = joblib.load(output / filename)
        np.testing.assert_allclose(restored.predict_proba(frame[FEATURES]), fitted.predict_proba(frame[FEATURES]))
        report["models"][name] = dict(settings=settings, threshold=threshold, validation_ap=float(ap),
                                      test=result, full_fit_artifact=filename)
    (output / "results.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--output", type=Path, default=ARTIFACTS / "comparison")
    args = parser.parse_args()
    compare(args.csv, args.output)
