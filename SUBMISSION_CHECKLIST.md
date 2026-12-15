# Task AI-C submission checklist

**Status: local deliverables verified. External submission is pending.** Deadline supplied for this task: **16 December 2026 at 11:59 PM IST**.

| Deliverable | Status | Evidence |
| --- | --- | --- |
| Data and primary model | Verified | The supplied synthetic CSV has 2,000 labelled rows. Its SHA-256 matches the benchmark manifest. The serving and benchmark CatBoost artifacts give identical probabilities on all rows. |
| Four benchmark models | Verified | Logistic regression, Random Forest, XGBoost and LightGBM artifacts load and predict. [Five-model results](artifacts/comparison/results.json) |
| Counsellor scoring workflow | Verified | Five validated inputs produce a 0–100 score, three individual TreeSHAP reasons and one of three actions. The queue supports sorting, search, filters, pagination and status updates. |
| Evaluation and prioritisation | Verified | The report distinguishes the 300-row held-out evaluation from the 2,000-row final fit. It documents classification, validation bands, calibration, cost and 20 individual held-out cases. [Evaluation](EVALUATION.md) |
| Follow-up timing | Application contract verified; historical timing unknown | The form asks for completed contacts and the API documents the scoring cutoff. The supplied CSV has no timestamps for an event-time audit. |
| Software and setup | Verified locally | Fresh locked Python and npm installs, production frontend build, dependency compatibility check and all 33 existing tests passed. Live API checks covered validation, model loading and persistence. |
| Browser review | Verified | Desktop and mobile workflows passed, including score sorting, scoring, saved records, empty filters, pagination, error recovery and comparison across five models. |
| Installation, architecture and API guide | Complete | [README](README.md), lockfiles, pinned Python requirements and optional environment example |
| Demonstration | Complete | [Captioned recording](demo/LeadScore-walkthrough.mp4), 3 minutes 25 seconds. Playback was decoded end to end. [Demo script](DEMO_SCRIPT.md) |
| Technical discussion | Complete | [Interview preparation](INTERVIEW_PREPARATION.md) |
| Repository hygiene | Checked locally | Dependency folders, local environments, SQLite records, private PDFs and tool caches are excluded. The source-file scan found no credential patterns, user-home paths or email addresses. The mock CSV contains enquiry IDs and five model inputs plus outcome. |
| Repository URL and reviewer access | Pending | A local Git repository is initialised. An externally accessible repository URL and reviewer access still need to be arranged. |
| Optional public live demo | Local demo available | The local dashboard and recording are available. A public deployment has not been verified. |
| Official task form | Pending | Submit the reviewed project link and recording by the deadline. Verify external links in a signed-out browser first. |
