import json
import hashlib
import os
import random
import sqlite3
from contextlib import closing
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from .schema import (ARTIFACTS, COURSES, DATA, FEATURES, LOCATIONS, ROOT, SOURCES,
                     Enquiry, NamedEnquiry, Workflow, load_enquiries)
from .scoring import model, score_many

app = FastAPI(title="LeadScore", version="1.0")


def connect():
    path = Path(os.environ.get("LEADSCORE_DB", ROOT / "runtime" / "workspace.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS enquiries (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS workflow (id INTEGER PRIMARY KEY, status TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    """)
    return db


@lru_cache(maxsize=1)
def demo_rows(anchor):
    data = load_enquiries()
    rows = data[FEATURES].to_dict("records")
    scores = score_many(rows)
    rng = random.Random(412)
    first = "Aarav Riya Karan Isha Aditya Neha Vihaan Kavya Arjun Ananya Dhruv Meera Dev Anika Ishaan Diya Nikhil Tara Aditi Naina Samar".split()
    last = "Mehta Sharma Desai Verma Nair Kulkarni Shah Rao Iyer Das Patel Jain Joshi Malhotra Kapoor Menon Reddy Bhat Roy Sinha".split()
    for idx, (row, result, joined) in enumerate(zip(rows, scores, data.joined), 1):
        row.update(result, id=idx, name=f"{rng.choice(first)} {rng.choice(last)}",
                   joined=bool(joined), status=rng.choice(["New", "New", "In progress", "Contacted"]),
                   created=(date.fromisoformat(anchor) - timedelta(days=rng.randrange(90))).isoformat())
    return rows


@app.get("/health")
def health():
    model()
    return {"status": "ok"}


@app.post("/score")
def score(enquiry: Enquiry):
    return score_many([enquiry.model_dump()])[0]


@app.get("/api/workspace")
def workspace():
    today = date.today().isoformat()
    with closing(connect()) as db, db:
        db.execute("INSERT OR IGNORE INTO settings VALUES ('anchor', ?)", (today,))
        anchor = db.execute("SELECT value FROM settings WHERE key='anchor'").fetchone()[0]
        added = [json.loads(body) | {"id": i + 2000} for i, body in db.execute("SELECT * FROM enquiries")]
        statuses = dict(db.execute("SELECT * FROM workflow"))
    # Re-score stored inputs with the active model, including records saved
    # before the model change. Keep their IDs, dates and workflow history.
    if added:
        for row, prediction in zip(added, score_many(added)):
            row.update(prediction)
    rows = [r | {"status": statuses.get(r["id"], r["status"])} for r in demo_rows(anchor) + added]
    report = json.loads((ARTIFACTS / "evaluation.json").read_text(encoding="utf8"))
    comparisons = ARTIFACTS / "comparison" / "results.json"
    if comparisons.is_file():
        comparison = json.loads(comparisons.read_text(encoding="utf8"))
        if (comparison["sha256"] == hashlib.sha256(DATA.read_bytes()).hexdigest()
                and comparison["seed"] == report["seed"]
                and comparison["models"][report["model"]]["test"]["pr_auc"] == report["test"]["pr_auc"]):
            report["comparison"] = {name: result["test"] for name, result in comparison["models"].items()}
    bench = ARTIFACTS / "benchmark.json"
    return dict(enquiries=rows, evaluation=report, today=today,
                benchmark=json.loads(bench.read_text(encoding="utf8")) if bench.exists() else None,
                courses=COURSES, sources=SOURCES, locations=LOCATIONS)


@app.post("/api/enquiries", status_code=201)
def add(enquiry: NamedEnquiry):
    row = enquiry.model_dump()
    row.update(score_many([row])[0], created=date.today().isoformat(), status="New", joined=None)
    with closing(connect()) as db, db:
        cursor = db.execute("INSERT INTO enquiries(payload) VALUES (?)", (json.dumps(row),))
        return row | {"id": cursor.lastrowid + 2000}


@app.patch("/api/enquiries/{enquiry_id}")
def change_status(enquiry_id: int, workflow: Workflow):
    with closing(connect()) as db, db:
        if not (1 <= enquiry_id <= 2000 or db.execute(
            "SELECT 1 FROM enquiries WHERE id=?", (enquiry_id - 2000,)).fetchone()):
            raise HTTPException(404, "Enquiry does not exist")
        db.execute("INSERT OR REPLACE INTO workflow VALUES (?, ?)", (enquiry_id, workflow.status))
    return workflow


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="dashboard")
