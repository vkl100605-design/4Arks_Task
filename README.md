# LeadScore

LeadScore helps coaching institute counsellors decide which student enquiry to contact next. A local CatBoost classifier estimates enrolment probability from five inputs and returns a 0–100 score, the three strongest prediction-specific reasons and a recommended action. A counsellor makes the outreach decision.

## Run the app

Tested on Windows with Python 3.13, uv and Node.js 24. Use the project root as the working directory. The fitted model and dataset are included.

```powershell
uv sync --frozen
npm.cmd ci
npm.cmd run build
uv run --frozen uvicorn leadscore.api:app --host 127.0.0.1 --port 8000
```

Open the [dashboard](http://127.0.0.1:8000) or [API reference](http://127.0.0.1:8000/docs). On macOS or Linux, use `npm` in place of `npm.cmd`. For frontend development, start the API and run `npm run dev` in a second terminal. For pip-based setup, use a fresh virtual environment and install `requirements.txt`. The lockfile records the verified uv environment.

## Workflow and scope

- **Overview** shows enquiry volume, observed conversion, score distribution and high-priority leads. Its period filter applies to the charts and priority queue.
- **Enquiries** starts with the highest scores. Click **Lead score** to reverse the order across the filtered queue. Search, filter, paginate, inspect a student, add an enquiry or update its workflow status. The browser saves the page-size preference.
- **Score enquiry** previews a scenario. Course, source, location, response minutes and **already completed** follow-ups are the only model inputs. A preview is saved only through the add-enquiry workflow.
- **Analytics and Model** show held-out metrics, all five benchmarks, calibration, action bands and a measured compute estimate. Demo names, dates and staff statuses are fictional display fields. New enquiries have an unknown outcome and are excluded from observed conversion.
- **Outside the implemented scope** are authentication, CRM integration, automatic calls or messages, real student data and admissions decisions. The application uses local inference and has no external AI service dependency.

## Architecture and files

React and Vite provide the UI. FastAPI and Pydantic validate requests. A cached CatBoost model scores enquiries and computes native TreeSHAP contributions. SQLite stores newly added enquiries and workflow changes. Pandas, NumPy and scikit-learn support the offline evaluation. Logistic regression, Random Forest, XGBoost and LightGBM are benchmarks.

```text
Browser → FastAPI → input validation → CatBoost → score, three reasons, action
                ↘ SQLite for saved enquiries and workflow state

data/enquiries.csv           Supplied 2,000-row synthetic dataset
leadscore/                   Schema, generator, training, scoring, API and audits
artifacts/model.joblib       Serving model fitted on all 2,000 rows
artifacts/evaluation.json    Evaluation split, CatBoost metrics and calibration
artifacts/comparison/        Five full-data fits and common-split benchmark results
artifacts/benchmark.json     Local request latency and cost estimate
src/                         Dashboard views and styles
tests/                       33 automated tests
demo/                        Captioned walkthrough
runtime/                     Local SQLite and temporary files, ignored by Git
```

No credentials are required. Set the optional `LEADSCORE_DB` environment variable to use a different database. The default is `runtime/workspace.sqlite3`. See [.env.example](.env.example) for the setting. Configure it in the launching shell.

## Data and modelling

The supplied CSV contains 1,142 joined and 858 not-joined enquiries. Its input columns are `course`, `source`, `response_time_minutes`, `num_follow_ups` and `location`. The loader maps `num_follow_ups` to `followups` and the labelled `outcome` to binary `joined`. The identifier and outcome are excluded from the feature matrix. The original generation procedure for the supplied file is unavailable. To generate an illustrative seeded dataset separately, run `uv run --frozen python -m leadscore.generate`. It writes `runtime/generated_enquiries.csv`.

The evaluation fits on 1,400 rows, selects model settings and classification thresholds on 300 validation rows, and reports on 300 held-out rows. CatBoost had the best average precision on validation (0.7664) and test (0.7557), the ranking metric relevant to a prioritised queue. Its test accuracy was 65.0%, precision 62.1%, recall 98.8% and F1 0.7630. Logistic regression had the highest test F1 (0.7700). The deployed CatBoost uses all 2,000 labelled records. New labels would be needed to evaluate that final fit independently.

Training and evaluation commands, for reproducing the results on demand:

```powershell
uv run --frozen python -m leadscore.train
uv run --frozen python -m leadscore.compare data/enquiries.csv
uv run --frozen python -m leadscore.review_cases
uv run --frozen python -m unittest discover -v
uv run --frozen python -m leadscore.benchmark
```

The first command writes the serving artifact and its evaluation. The second writes the five-model benchmark artifacts. Restart the API after replacing a fitted artifact. Load only trusted local joblib files.

## API

`POST /score` requires all five fields. Response time is an integer from 0 to 10,080 minutes and follow-ups is an integer from 0 to 50. Course, source and location must match a category offered by the form or OpenAPI schema. Invalid numbers, missing values, unknown categories and extra fields return HTTP 422 with the field name.

Example request:

```json
{
  "course": "NEET",
  "source": "Referral",
  "location": "Thane",
  "response_time_minutes": 3,
  "followups": 5
}
```

Measured response from the serving model:

```json
{
  "score": 92,
  "reasons": [
    "A 3-minute response raises the estimate.",
    "Source (Referral) raises the estimate.",
    "The follow-up count (5) raises the estimate."
  ],
  "next_action": "Call today"
}
```

The score is the predicted probability multiplied by 100 and rounded. Native TreeSHAP attributes the change in predicted log-odds relative to a reference value to the five inputs. The API ranks contributions by absolute size and describes their directions. These are model associations. Scores of 75–100 recommend a call today, 45–74 recommend sending fee details and 0–44 recommend a follow-up in three days.

| Endpoint | Behaviour |
| --- | --- |
| GET /health | Load the model and return its health status |
| GET /api/workspace | Read demo and saved enquiries, categories, model evaluation and measured cost |
| POST /score | Return score, three reasons and action |
| POST /api/enquiries | Accept the scoring fields and a nonblank student name, persist a scored record and return HTTP 201 |
| PATCH /api/enquiries/{id} | Accept a status of New, In progress or Contacted. Unknown IDs return HTTP 404 |

## Cost, limitations and next steps

The local benchmark averaged 12.99 ms per scoring request including explanations. At an assumed USD 0.05 per active compute hour, 100 requests cost about USD 0.000018 in active compute. External AI API charges are zero. Always-on hosting, storage and networking have separate costs.

The CSV contains no follow-up event times. Only counts completed before scoring belong in this workflow. For real institute use, collect timestamped events with consent, freeze a prediction timestamp, define the enrolment window, and validate on later intakes. Review calibration, location-related differences, outreach capacity and drift with counsellors.

[Evaluation and 20 case records](EVALUATION.md) · [Walkthrough](demo/LeadScore-walkthrough.mp4) · [Demo script](DEMO_SCRIPT.md) · [Interview preparation](INTERVIEW_PREPARATION.md) · [Submission checklist](SUBMISSION_CHECKLIST.md)
