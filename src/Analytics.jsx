import React from "react";
import {
  Activity,
  BadgeCheck,
  Crosshair,
  Layers3,
  TrendingUp,
} from "lucide-react";
import { Metric, pct } from "./shared";

function Facts({ rows }) {
  return (
    <dl className="facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Analytics({ data, modelPage = false }) {
  const e = data.evaluation,
    b = data.benchmark;
  const comparison = Object.entries(e.comparison ?? { [e.model]: e.test });
  if (modelPage)
    return (
      <>
        <header className="page-heading">
          <div>
            <h1>Model</h1>
            <p>Training assumptions and scoring behaviour.</p>
          </div>
        </header>
        <div className="analysis-grid">
          <section className="card padded">
            <h2>Model details</h2>
            <Facts
              rows={[
                ["Classifier", e.model],
                ["Trees", e.n_estimators],
                ["Maximum tree depth", e.max_depth],
                [
                  "Deployed model training rows",
                  e.deployment_train_size.toLocaleString(),
                ],
                ["Evaluation training rows", e.train_size.toLocaleString()],
                ["Evaluation validation rows", e.validation_size],
                ["Evaluation test rows", e.test_size],
                ["Decision threshold", e.threshold],
                ["Random seed", e.seed],
              ]}
            />
          </section>
          <section className="card padded">
            <h2>How scores work</h2>
            <p className="body-copy">
              The model estimates enrolment probability from course, source,
              response time, follow-ups and location. The rounded percentage
              becomes the lead score.
            </p>
            <p className="body-copy">
              CatBoost’s SHAP values show how each input shifts the predicted
              log-odds of enrolment. The three largest shifts explain each
              score.
            </p>
          </section>
          <section className="card padded">
            <h2>Action bands</h2>
            <p>Observed enrolment on held-out records</p>
            <Facts
              rows={e.bands.map((r, i) => [
                ["75–100", "45–74", "0–44"][i] + " · " + r.action,
                pct(r.joined_rate) + " joined (" + r.count + ")",
              ])}
            />
          </section>
          <section className="card padded">
            <h2>Calibration</h2>
            <p>Mean prediction and observed enrolment by band</p>
            <table className="calibration">
              <thead>
                <tr>
                  <th>Score band</th>
                  <th>Predicted</th>
                  <th>Observed</th>
                </tr>
              </thead>
              <tbody>
                {e.calibration.map((r) => (
                  <tr key={r.band}>
                    <td>{r.band}</td>
                    <td>{pct(r.predicted)}</td>
                    <td>{pct(r.observed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </>
    );
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Model evaluation</h1>
          <p>
            Held-out results from the evaluation split, measured before the
            final fit on all {e.deployment_train_size.toLocaleString()}{" "}
            enquiries.
          </p>
        </div>
        <span className="neutral-chip">
          <Layers3 size={15} />
          Test set · {e.test_size} cases
        </span>
      </header>
      <div className="metrics">
        {[
          ["Accuracy", "accuracy", Crosshair, "violet"],
          ["Precision", "precision", Layers3, "blue"],
          ["Recall", "recall", TrendingUp, "mint"],
          ["F1 score", "f1", BadgeCheck, "amber"],
        ].map(([label, key, icon, tone]) => (
          <Metric
            key={key}
            title={label}
            value={e.test[key].toFixed(3)}
            icon={icon}
            tone={tone}
          />
        ))}
      </div>
      <div className="analysis-grid">
        <section className="card padded">
          <h2>Confusion matrix</h2>
          <p>Actual outcomes by predicted class</p>
          <table className="matrix">
            <caption>Predicted outcome</caption>
            <thead>
              <tr>
                <th>Actual ↓</th>
                <th>Joined</th>
                <th>Not joined</th>
              </tr>
            </thead>
            <tbody>
              {e.matrix.map((row, i) => (
                <tr key={i}>
                  <th>{i ? "Not joined" : "Joined"}</th>
                  {row.map((v, j) => (
                    <td className={i === j ? "correct" : ""} key={j}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="analysis-stack">
          <section className="card padded">
            <h2>Compute estimate</h2>
            {b ? (
              <>
                <div className="cost">
                  <Activity />
                  <strong>${b.cost_per_100.toFixed(6)}</strong>
                  <span>per 100 requests</span>
                </div>
                <p>
                  Active compute at an assumed ${b.hourly_rate}/hour ·{" "}
                  {b.mean_ms.toFixed(2)} ms per request
                </p>
              </>
            ) : (
              <p>Run the local benchmark to measure inference cost.</p>
            )}
          </section>
          <section className="card padded">
            <h2>Evaluation details</h2>
            <Facts
              rows={[
                ["Model", e.model],
                ["Average precision (PR-AUC)", e.test.pr_auc.toFixed(3)],
                ["Brier score", e.test.brier.toFixed(3)],
                ["Classification threshold", e.threshold],
              ]}
            />
          </section>
        </div>
      </div>
      <section className="card padded model-comparison">
        <h2>Model comparison</h2>
        <p>
          Same {e.test_size} held-out enquiries, with each model’s threshold
          selected on validation data.
        </p>
        <table className="calibration">
          <thead>
            <tr>
              <th>Metric</th>
              {comparison.map(([name]) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["Accuracy", "accuracy"],
              ["Precision", "precision"],
              ["Recall", "recall"],
              ["F1 score", "f1"],
              ["Average precision", "pr_auc"],
            ].map(([label, key]) => (
              <tr key={key}>
                <td>{label}</td>
                {comparison.map(([name, values]) => (
                  <td key={name}>{values[key].toFixed(3)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
