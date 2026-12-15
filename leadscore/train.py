import json

import joblib
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, brier_score_loss,
                             confusion_matrix, f1_score, precision_score, recall_score)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

from .generate import SEED, generate
from .schema import ARTIFACTS, CATEGORIES, DATA, FEATURES, NUMERIC, load_enquiries
from .scoring import action


def metrics(y, probabilities, threshold):
    predicted = probabilities >= threshold
    return {name: float(fn(y, predicted)) for name, fn in [
        ("accuracy", accuracy_score), ("precision", precision_score),
        ("recall", recall_score), ("f1", f1_score)]} | {
        "pr_auc": float(average_precision_score(y, probabilities)),
        "brier": float(brier_score_loss(y, probabilities))}


def select_threshold(y, probabilities):
    return max((i / 100 for i in range(5, 96)),
               key=lambda threshold: f1_score(y, probabilities >= threshold))


def reference_results(classifier, validation_inputs, validation_labels, test_inputs, test_labels):
    probabilities = classifier.predict_proba(validation_inputs)[:, 1]
    threshold = select_threshold(validation_labels, probabilities)
    return dict(threshold=threshold, validation=metrics(validation_labels, probabilities, threshold),
                test=metrics(test_labels, classifier.predict_proba(test_inputs)[:, 1], threshold))


def train():
    df = load_enquiries() if DATA.exists() else generate()
    if len(df) != 2000:
        raise ValueError(f"Expected 2,000 labelled training rows in {DATA}, found {len(df):,}.")
    train_set, hold = train_test_split(df, test_size=.30, stratify=df.joined, random_state=SEED)
    val, test = train_test_split(hold, test_size=.5, stratify=hold.joined, random_state=SEED)
    features = ColumnTransformer([
        ("category", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORIES),
        ("response", make_pipeline(FunctionTransformer(np.log1p), StandardScaler()), ["response_time_minutes"]),
        ("followups", StandardScaler(), ["followups"]),
    ])
    reference = Pipeline([("features", features), ("classifier", LogisticRegression(max_iter=500))])
    reference.fit(train_set[FEATURES], train_set.joined)

    tree_features = ColumnTransformer([
        ("category", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORIES),
        ("numeric", "passthrough", NUMERIC),
    ])
    train_values = tree_features.fit_transform(train_set[FEATURES])
    val_values = tree_features.transform(val[FEATURES])
    # Longer delays lower intent; follow-ups peak mid-range in the dataset so keep them unconstrained.
    constraints = (0,) * (train_values.shape[1] - 2) + (-1, 0)
    # Reproduce the previous validation-selected XGBoost model for comparison.
    xgb = XGBClassifier(n_estimators=220, max_depth=1, learning_rate=.05,
                        min_child_weight=4, reg_lambda=3, subsample=.9,
                        monotone_constraints=constraints, tree_method="hist",
                        objective="binary:logistic", n_jobs=1, random_state=SEED)
    xgb.fit(train_values, train_set.joined)
    forest = RandomForestClassifier(n_estimators=200, max_depth=4, min_samples_leaf=5,
                                    max_features=.7, monotonic_cst=constraints,
                                    n_jobs=1, random_state=SEED)
    forest.fit(train_values, train_set.joined)
    candidates = []
    for depth in (2, 4, 6):
        candidate = CatBoostClassifier(
            iterations=240, depth=depth, learning_rate=.05, loss_function="Logloss",
            cat_features=CATEGORIES, one_hot_max_size=6,
            monotone_constraints={"response_time_minutes": -1},
            random_seed=SEED, thread_count=1, allow_writing_files=False, verbose=False,
        )
        candidate.fit(train_set[FEATURES], train_set.joined)
        candidate_val = candidate.predict_proba(val[FEATURES])[:, 1]
        candidates.append((average_precision_score(val.joined, candidate_val), candidate, candidate_val))
    _, selected, vp = max(candidates, key=lambda item: item[0])
    threshold = select_threshold(val.joined, vp)
    dummy = DummyClassifier(strategy="prior").fit(train_set[FEATURES], train_set.joined)
    base = dummy.predict_proba(val[FEATURES])[:, 1]
    prob = selected.predict_proba(test[FEATURES])[:, 1]
    groups = np.array([action(s) for s in np.rint(prob * 100)])
    bands = []
    for name in ("Call today", "Send fee details", "Follow up in 3 days"):
        mask = groups == name
        bands.append({"action": name, "count": int(mask.sum()),
                      "joined_rate": float(test.joined[mask].mean()) if mask.any() else None})
    calibration = []
    for low in range(0, 100, 20):
        mask = (prob >= low/100) & (prob < (low+20)/100)
        if mask.any():
            calibration.append(dict(band=f"{low}–{low+20}%", count=int(mask.sum()),
                                    predicted=float(prob[mask].mean()), observed=float(test.joined[mask].mean())))
    test_values = tree_features.transform(test[FEATURES])
    report = dict(model="CatBoost", seed=SEED, train_size=len(train_set),
                  max_depth=selected.get_param("depth"), n_estimators=selected.tree_count_,
                  forest_reference=reference_results(forest, val_values, val.joined, test_values, test.joined),
                  xgboost_reference=reference_results(xgb, val_values, val.joined, test_values, test.joined),
                  depth_validation_ap={str(t.get_param("depth")): float(ap) for ap, t, _ in candidates},
                  logistic_reference=reference_results(reference, val[FEATURES], val.joined, test[FEATURES], test.joined),
                  validation_size=len(val), test_size=len(test), threshold=round(float(threshold), 2),
                  validation=metrics(val.joined, vp, threshold),
                  baseline_validation=metrics(val.joined, base, float(base[0])),
                  test=metrics(test.joined, prob, threshold), calibration=calibration,
                  matrix=confusion_matrix(test.joined, prob >= threshold, labels=[1, 0]).tolist(),
                  bands=bands)
    # Freeze the evaluation results before fitting the serving pipeline.
    deployed = CatBoostClassifier(**selected.get_params()).fit(df[FEATURES], df.joined)
    report["deployment_train_size"] = len(df)
    ARTIFACTS.mkdir(exist_ok=True)
    joblib.dump(deployed, ARTIFACTS / "model.joblib", compress=3)
    (ARTIFACTS / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(json.dumps(report["test"], indent=2))


if __name__ == "__main__":
    train()
