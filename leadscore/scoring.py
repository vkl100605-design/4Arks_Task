from functools import lru_cache

import joblib
import numpy as np
import pandas as pd
from catboost import Pool

from .schema import ARTIFACTS, CATEGORIES, FEATURES


@lru_cache
def model():
    return joblib.load(ARTIFACTS / "model.joblib")


def action(score):
    if score >= 75:
        return "Call today"
    if score >= 45:
        return "Send fee details"
    return "Follow up in 3 days"


def score_many(rows, classifier=None):
    frame = pd.DataFrame(rows)[FEATURES]
    if classifier is None:
        classifier = model()
    enquiries = Pool(frame, cat_features=CATEGORIES)
    probabilities = classifier.predict_proba(enquiries, thread_count=1)[:, 1]
    scores = np.rint(probabilities * 100).astype(int)
    # Each original input has one SHAP value; the last column is the expected margin.
    effects = classifier.get_feature_importance(enquiries, type="ShapValues", thread_count=1)[:, :-1]
    output = []
    for row, score, effect in zip(frame.to_dict("records"), scores.tolist(), effects):
        labels = [f"{key.title()} ({row[key]})" for key in CATEGORIES]
        labels += [f"A {row['response_time_minutes']}-minute response", f"The follow-up count ({row['followups']})"]
        reasons = []
        for i in np.argsort(-np.abs(effect), kind="stable")[:3]:
            if abs(effect[i]) < 1e-7:
                reasons.append(f"{labels[i]} has no effect on this estimate.")
            else:
                direction = "raises" if effect[i] > 0 else "lowers"
                reasons.append(f"{labels[i]} {direction} the estimate.")
        output.append(dict(score=score, reasons=reasons, next_action=action(score)))
    return output
