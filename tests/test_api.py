import os
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd
import numpy as np
from catboost import CatBoostClassifier, Pool
from fastapi.testclient import TestClient

from leadscore.api import app
from leadscore.scoring import action, model
from leadscore.schema import CATEGORIES, DATA, FEATURES, load_enquiries

BASE = dict(course="NEET", source="Instagram", response_time_minutes=35, followups=2, location="Thane")


class ScoringTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def check(self, changes, expected):
        response = self.client.post("/score", json=BASE | changes)
        self.assertEqual(response.status_code, 200, response.text)
        row = response.json()
        self.assertTrue(0 <= row["score"] <= 100)
        self.assertEqual(row["next_action"], expected)
        self.assertEqual(len(set(row["reasons"])), 3)

    def test_high_intent(self):
        self.check(dict(source="Referral", response_time_minutes=3, followups=5), "Call today")

    def test_medium_intent(self):
        self.check(dict(source="Instagram", response_time_minutes=30, followups=2), "Send fee details")

    def test_low_intent(self):
        self.check(dict(source="Education Fair", response_time_minutes=360, followups=0), "Follow up in 3 days")

    def test_fast_walk_in(self):
        self.check(dict(source="Walk-in", response_time_minutes=1, followups=4), "Call today")

    def test_slow_web(self):
        self.check(dict(source="Website", response_time_minutes=720, followups=1), "Follow up in 3 days")

    def test_zero_response_time(self):
        self.check(dict(response_time_minutes=0, followups=4), "Call today")

    def test_maximum_delay(self):
        self.check(dict(response_time_minutes=10080, followups=0), "Follow up in 3 days")

    def test_maximum_followups(self):
        # Counts above the dataset's cap reach the same terminal leaves.
        at_cap = self.client.post("/score", json=BASE | {"followups": 6})
        maximum = self.client.post("/score", json=BASE | {"followups": 50})
        self.assertEqual(maximum.status_code, 200)
        row = maximum.json()
        self.assertEqual(row["score"], at_cap.json()["score"])
        self.assertEqual(row["next_action"], action(row["score"]))
        self.assertEqual(len(set(row["reasons"])), 3)

    def test_faster_response_raises_score(self):
        def score(minutes):
            return self.client.post("/score", json=BASE | {"response_time_minutes": minutes}).json()["score"]
        self.assertGreater(score(5), score(600))

    def test_all_action_boundaries(self):
        for score, expected in [(0,"Follow up in 3 days"), (44,"Follow up in 3 days"),
                                (45,"Send fee details"), (74,"Send fee details"), (75,"Call today"), (100,"Call today")]:
            self.assertEqual(action(score), expected)

    def test_health(self):
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})

    def test_deployed_catboost_matches_full_dataset_fit(self):
        data = load_enquiries(DATA)
        self.assertEqual(len(data), 2000)
        deployed = model()
        self.assertIsInstance(deployed, CatBoostClassifier)
        reproduced = CatBoostClassifier(**deployed.get_params()).fit(data[FEATURES], data.joined)
        np.testing.assert_array_equal(deployed.get_leaf_values(), reproduced.get_leaf_values())
        np.testing.assert_array_equal(deployed.predict_proba(data[FEATURES]), reproduced.predict_proba(data[FEATURES]))

    def test_explanation_matches_native_shap_values(self):
        classifier = model()
        frame = pd.DataFrame([BASE])[FEATURES]
        sample = Pool(frame, cat_features=CATEGORIES)
        terms = classifier.get_feature_importance(sample, type="ShapValues", thread_count=1)[0]
        self.assertAlmostEqual(terms.sum(), classifier.predict(sample, prediction_type="RawFormulaVal")[0])
        names = [key.title() for key in CATEGORIES] + ["minute response", "follow-up count"]
        groups = dict(zip(names, terms[:-1]))
        prediction = self.client.post("/score", json=BASE).json()
        self.assertEqual(prediction["score"], round(float(classifier.predict_proba(frame)[0, 1]) * 100))
        for reason, (name, impact) in zip(prediction["reasons"], sorted(groups.items(), key=lambda g: -abs(g[1]))):
            self.assertIn(name, reason)
            self.assertIn("raises" if impact > 0 else "lowers", reason)


# Each labelled input is reported independently by unittest.
INVALID_CASES = [
    ("unknown_course", {"course":"Chess"}), ("unknown_source", {"source":"Flyer"}),
    ("unknown_location", {"location":"Atlantis"}), ("empty_course", {"course":""}),
    ("negative_delay", {"response_time_minutes":-1}), ("excessive_delay", {"response_time_minutes":10081}),
    ("negative_followups", {"followups":-1}), ("excessive_followups", {"followups":51}),
    ("fractional_followups", {"followups":2.5}), ("boolean_delay", {"response_time_minutes":True}),
    ("null_location", {"location":None}), ("numeric_string", {"response_time_minutes":"10"}),
    ("outcome_leakage", {"joined":True}),
]


def invalid_test(body):
    def case(self):
        self.assertEqual(self.client.post("/score", json=body).status_code, 422)
    return case


for name, changes in INVALID_CASES:
    setattr(ScoringTests, "test_reject_" + name, invalid_test(BASE | changes))
for field in BASE:
    setattr(ScoringTests, "test_missing_" + field, invalid_test({k:v for k,v in BASE.items() if k != field}))


class WorkspaceTests(unittest.TestCase):
    def test_queue_persistence(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {"LEADSCORE_DB": str(Path(folder)/"test.db")}), TestClient(app) as client:
            self.assertEqual(len(client.get("/api/workspace").json()["enquiries"]), 2000)
            created = client.post("/api/enquiries", json=BASE | {"name":"Demo Student"})
            self.assertEqual(created.status_code, 201)
            ident = created.json()["id"]
            self.assertIsNone(created.json()["joined"])
            self.assertEqual(client.patch(f"/api/enquiries/{ident}",json={"status":"Contacted"}).status_code,200)
            result = client.get("/api/workspace").json()["enquiries"]
            self.assertEqual(len(result), 2001)
            self.assertEqual(next(r for r in result if r["id"] == ident)["status"], "Contacted")
            self.assertEqual(client.patch("/api/enquiries/99999",json={"status":"New"}).status_code,404)

    def test_legacy_enquiry_uses_active_model(self):
        with tempfile.TemporaryDirectory() as folder:
            db_path = str(Path(folder) / "legacy.db")
            with patch.dict(os.environ, {"LEADSCORE_DB": db_path}), TestClient(app) as client:
                row = client.post("/api/enquiries", json=BASE | {"name": "Existing Student"}).json()
                expected = client.post("/score", json=BASE).json()
                legacy = row | {"score": 0, "reasons": ["legacy"], "next_action": "Follow up in 3 days"}
                with sqlite3.connect(db_path) as db:
                    db.execute("UPDATE enquiries SET payload=? WHERE id=1", (json.dumps(legacy),))
                db.close()
                current = client.get("/api/workspace").json()["enquiries"][-1]
                self.assertEqual({k: current[k] for k in expected}, expected)
                self.assertEqual(current["id"], row["id"])
