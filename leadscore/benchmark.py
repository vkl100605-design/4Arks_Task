import json
from statistics import mean, median
from time import perf_counter

import numpy as np
from fastapi.testclient import TestClient

from .api import app
from .schema import ARTIFACTS, COURSES, LOCATIONS, SOURCES


def benchmark():
    samples = []
    rate = .05  # Illustrative USD per active compute hour, not a vendor quote.
    body = dict(course=COURSES[2], source=SOURCES[1], location=LOCATIONS[0], followups=2, response_time_minutes=15)
    with TestClient(app) as client:
        for i in range(210):
            body["response_time_minutes"] = 1 + i
            start = perf_counter()
            response = client.post("/score", json=body)
            elapsed = (perf_counter() - start) * 1000
            response.raise_for_status()
            if i >= 10:
                samples.append(elapsed)
    report = dict(requests=len(samples), mean_ms=mean(samples), median_ms=median(samples),
                  p95_ms=float(np.percentile(samples, 95)), hourly_rate=rate,
                  cost_per_100=100 * mean(samples) / 3600000 * rate)
    (ARTIFACTS / "benchmark.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    benchmark()
