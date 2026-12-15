"""Reproduce the frozen evaluation fit to audit its bands and individual predictions."""
import json

from catboost import CatBoostClassifier
from sklearn.metrics import average_precision_score, confusion_matrix
from sklearn.model_selection import train_test_split

from .schema import ARTIFACTS, FEATURES, load_enquiries
from .scoring import model, score_many


def review():
    data = load_enquiries()
    report = json.loads((ARTIFACTS / "evaluation.json").read_text(encoding="utf8"))
    seed = report["seed"]
    train, hold = train_test_split(data, test_size=.3, stratify=data.joined, random_state=seed)
    val, test = train_test_split(hold, test_size=.5, stratify=hold.joined, random_state=seed)
    classifier = CatBoostClassifier(**model().get_params()).fit(train[FEATURES], train.joined)
    probabilities = classifier.predict_proba(test[FEATURES])[:, 1]
    matrix = confusion_matrix(test.joined, probabilities >= report["threshold"], labels=[1, 0])
    if (matrix.tolist() != report["matrix"]
            or abs(average_precision_score(test.joined, probabilities) - report["test"]["pr_auc"]) > 1e-10):
        raise ValueError("Reconstructed evaluation fit differs from the saved results.")
    validation = val.assign(action=[r["next_action"] for r in score_many(val, classifier)])
    bands = validation.groupby("action").joined.agg(["size", "sum", "mean"])
    cases = test.sort_values("enquiry_id").head(20)
    print(json.dumps({
        "validation_bands": bands.to_dict("index"),
        "cases": [row | result for row, result in zip(cases.to_dict("records"), score_many(cases, classifier))],
    }, indent=2))


if __name__ == "__main__":
    review()
