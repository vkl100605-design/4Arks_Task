"""Generate independent, noisy synthetic enrolment outcomes."""
import numpy as np
import pandas as pd

from .schema import COURSES, DATA, LOCATIONS, SOURCES

SEED = 412


def generate(output=DATA):
    rng = np.random.default_rng(SEED)
    n = 2000
    course = rng.choice(len(COURSES), n, p=[.26, .25, .25, .14, .10])
    source = rng.choice(len(SOURCES), n, p=[.26, .20, .17, .17, .15, .05])
    location = rng.choice(LOCATIONS, n, p=[.32, .22, .14, .13, .13, .06])
    minutes = np.clip(rng.lognormal(3.6, 1.1, n).round(), 2, 1440).astype(int)
    followups = np.minimum(rng.poisson(2.1, n), 6)
    logits = (1.45 + np.array([.12, .20, .28, -.12, -.05])[course]
              + np.array([-.35, .95, .35, -.40, .80, -.15])[source]
              - .85 * np.log1p(minutes) + .50 * followups - .12 * np.maximum(followups - 3, 0) ** 2
              + rng.normal(0, .52, n))
    frame = pd.DataFrame({
        "course": np.array(COURSES)[course], "source": np.array(SOURCES)[source],
        "response_time_minutes": minutes, "followups": followups, "location": location,
        "joined": rng.binomial(1, 1 / (1 + np.exp(-logits))),
    })
    output.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(output, index=False)
    return frame


if __name__ == "__main__":
    from .schema import ROOT
    generate(ROOT / "runtime" / "generated_enquiries.csv")
