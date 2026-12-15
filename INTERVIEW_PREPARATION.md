# Interview preparation

**Why choose CatBoost when logistic regression has better accuracy?** The counsellor works down a ranked list. Average precision measures whether positives appear early in that list across thresholds. CatBoost led validation at 0.7664 and test at 0.7557. Logistic regression reached 0.7700 test F1. The test-set advantage in ranking is small and depends on this synthetic population.

**Which inputs does the model use?** Course, source, location, first-response delay and the count of completed follow-ups. CatBoost receives the three categorical fields by name and internally one-hot encodes fields with up to six levels. The model uses 240 depth-two trees, a 0.05 learning rate and a non-increasing constraint on response time.

**What was held out?** A seeded stratified split yielded 1,400 training, 300 validation and 300 test rows. Validation selected tree depth and the binary threshold. The 300 test rows produced the reported comparison. The final serving fit subsequently used all 2,000 rows. A fresh cohort would be needed to assess that exact fit independently.

**What does a score of 75 mean?** It is a predicted enrolment probability rounded to an integer percentage. Among the 59 test enquiries scoring at least 75, 48 joined. That group rate cannot guarantee an outcome for an individual. The calibration table compares predicted and observed rates by probability range.

**Why use 0.32 for classification but 75 for a call?** They answer different questions. Maximising validation F1 selected 0.32 for reporting a binary prediction. A call costs more counsellor time than sending fee details. The fixed action thresholds assign calls at 75+, messages at 45–74 and later follow-ups at 0–44. The validation enrolment rates were 84.3%, 60.2% and 34.9% in those groups.

**How do you explain a single prediction?** CatBoost computes one TreeSHAP contribution per input, plus a reference log-odds value. Their sum reconstructs the raw prediction. Sorting the five signed contributions by absolute magnitude yields three individual reasons. A positive source contribution means that this fitted model raised its estimate for that record. It does not establish that changing the source causes enrolment.

**Could follow-ups leak the outcome?** Yes. At scoring time, only already-completed contacts are eligible. The API schema and form state that interpretation. The supplied CSV lacks event timestamps, so historical availability remains unverified. For an institute, join events as of a recorded scoring cutoff, exclude later contacts and train against a subsequent outcome window.

**What does the confusion matrix imply for staff?** At 0.32 the model identified 169 enrolments, missed two, flagged 103 non-enrolments and correctly rejected 26. Calling everyone above that threshold would flag 272 of 300 enquiries. The separate high-priority action band contained just 59 test enquiries.

**How did you check software correctness?** The 33 tests cover prediction profiles, action boundaries, missing and invalid inputs, persisted enquiries and status changes. They independently reproduce the full-data model and compare reasons to native SHAP values. Desktop and mobile browser checks exercise scoring, sorting, filtering, pagination and error recovery.

**What does inference cost?** A local batch of 200 sequential API calls after ten warm-ups averaged 12.99 ms per request. At an assumed USD 0.05 per active compute hour, 100 requests cost about USD 0.000018. External AI fees are zero. Actual hosting depends on idle capacity, concurrency, storage and network usage.

**What changes for real deployment?** Collect consented records, define outcome and prediction times, keep the same student out of multiple partitions, and evaluate on later intakes. Review subgroup calibration, whether location should be used, daily call capacity and drift. Measure the incremental effect of actions in a controlled pilot. Add access control and retention policies before storing identifiable student data.
