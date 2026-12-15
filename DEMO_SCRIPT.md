# LeadScore walkthrough

**Target length: about four minutes.** Start at Overview in a clean mock workspace. The included recording uses captions. These speaker notes can also be used for a narrated demonstration.

| Time | On screen | What to explain |
| --- | --- | --- |
| 0:00–0:30 | Overview and date range | “Admissions counsellors have limited calling time. This workspace helps them decide whom to contact next. There are 2,000 synthetic enquiries. Conversion counts only known enrolment outcomes.” Change the date range and show the resulting distribution. |
| 0:30–1:05 | Enquiries and student detail | Sort by lead score. Filter to high-scoring referrals and open a student. “The queue is ordered by estimated likelihood to join. Each record gives a score, the three inputs that moved this prediction most, and a concrete next action.” |
| 1:05–1:45 | Add enquiry | Enter a fictional name, course, source, location, first-response minutes and contacts already completed. Save, reload and find the record. “SQLite persists the enquiry and its workflow status. A newly saved enquiry has an unknown outcome.” |
| 1:45–2:20 | Score enquiry | Select NEET, Referral, Thane, a three-minute response and five completed follow-ups. The deployed model returns **92 / Call today**. Show the three reasons. Change only the delay to 480 minutes and the count to zero. The score becomes **28 / Follow up in 3 days**. “These are associations learned from this synthetic data.” |
| 2:20–3:10 | Analytics and five-model comparison | “The same split was used for all five classifiers. CatBoost had the highest test average precision, 0.756, which fits the queue-ranking objective. Logistic regression had the highest F1. At its own validation-selected cutoff, CatBoost detected 169 of 171 enrolments and flagged 103 non-enrolments.” |
| 3:10–3:45 | Model, action bands and compute | “The held-out results come from 1,400 training rows, 300 validation rows and 300 test rows. The serving model was refitted on all 2,000. Our call-today band had 43 enrolments in 51 validation cases. Local inference incurs zero external AI API fees, with estimated active compute of about USD 0.000018 per 100 requests.” |
| 3:45–4:00 | Return to Overview | “A counsellor owns the outreach decision. A real rollout needs timestamped follow-ups, later-intake evaluation and evidence that prioritisation improves outreach under the institute’s call capacity.” |

The score examples refer to the saved serving artifact. Use [EVALUATION.md](EVALUATION.md) for the separate evaluation-fit case records.
