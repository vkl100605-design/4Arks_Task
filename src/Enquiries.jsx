import React, { useState } from "react";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SearchX,
  Sparkles,
} from "lucide-react";
import {
  Action,
  Avatar,
  Dialog,
  fmt,
  LeadTable,
  ordered,
  priority,
  request,
  Select,
} from "./shared";

export function Reasons({ row }) {
  return (
    <div className="explanation">
      <h3>Top 3 reasons</h3>
      <ol>
        {row.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <div className="recommend">
        <small>Suggested next action</small>
        <strong>
          <Action value={row.next_action} />
        </strong>
      </div>
    </div>
  );
}

export function Form({ data, adding = false, done }) {
  const [fields, setFields] = useState({
    name: "",
    course: data.courses[0],
    source: data.sources[0],
    location: data.locations[0],
    response_time_minutes: "15",
    followups: "2",
  });
  const [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const change = (key, value) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setResult(null);
    setError("");
  };
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { name, ...rest } = fields;
    const body = {
      ...rest,
      response_time_minutes: Number(rest.response_time_minutes),
      followups: Number(rest.followups),
    };
    try {
      if (adding)
        done(
          await request("/api/enquiries", "POST", {
            ...body,
            name: name.trim(),
          }),
        );
      else setResult(await request("/score", "POST", body));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={adding ? "" : "scoring-layout"}>
      <form
        onSubmit={submit}
        className={adding ? "enquiry-form" : "card enquiry-form"}
      >
        {!adding && <h2>Enquiry details</h2>}
        <fieldset disabled={busy}>
          <label>
            Student name{!adding && <small>Optional</small>}
            <input
              maxLength="80"
              required={adding}
              pattern={adding ? ".*\\S.*" : undefined}
              placeholder="Enter student name"
              value={fields.name}
              onChange={(e) => change("name", e.target.value)}
            />
          </label>
          <div className="form-grid">
            {[
              ["Course", "course", data.courses],
              ["Source", "source", data.sources],
            ].map(([label, key, list]) => (
              <label key={key}>
                {label}
                <Select
                  label={label}
                  value={fields[key]}
                  onChange={(e) => change(key, e.target.value)}
                >
                  {list.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </label>
            ))}
            <label>
              Response time (minutes)
              <input
                type="number"
                required
                min="0"
                max="10080"
                value={fields.response_time_minutes}
                onChange={(e) =>
                  change("response_time_minutes", e.target.value)
                }
              />
            </label>
            <label>
              Completed follow-ups
              <input
                type="number"
                required
                min="0"
                max="50"
                value={fields.followups}
                onChange={(e) => change("followups", e.target.value)}
              />
            </label>
          </div>
          <label>
            Location
            <Select
              label="Location"
              value={fields.location}
              onChange={(e) => change("location", e.target.value)}
            >
              {data.locations.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button type="submit" className="primary wide">
            <Sparkles size={16} />
            {busy
              ? "Scoring…"
              : adding
                ? "Score and add enquiry"
                : "Score enquiry"}
          </button>
        </fieldset>
      </form>
      {!adding && (
        <section
          aria-live="polite"
          className={"card result" + (!result ? " waiting" : "")}
        >
          {result ? (
            <>
              <div className="result-score">
                <div>
                  <small>Lead score</small>
                  <strong>
                    {result.score}
                    <em> / 100</em>
                  </strong>
                  <span
                    className={"score " + priority(result.score).toLowerCase()}
                  >
                    {priority(result.score)} priority
                  </span>
                </div>
                <Award size={40} />
              </div>
              <Reasons row={result} />
            </>
          ) : (
            <div>
              <span className="result-symbol">
                <Sparkles size={27} />
              </span>
              <h2>Your scoring result</h2>
              <p>
                Score an enquiry to see its enrolment estimate, top three
                reasons and suggested next action.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function Detail({ row, close, update }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function status(value) {
    setBusy(true);
    setError("");
    try {
      await request("/api/enquiries/" + row.id, "PATCH", { status: value });
      update({ ...row, status: value });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Enquiry details" close={close}>
      <div className="detail">
        <div className="person">
          <Avatar row={row} />
          <div>
            <h2>{row.name}</h2>
            <p>
              {row.course} · {row.location}
            </p>
          </div>
          <span className={"score " + priority(row.score).toLowerCase()}>
            {row.score} / 100
          </span>
        </div>
        <dl className="details-list">
          {[
            ["Source", row.source],
            ["Response time", row.response_time_minutes + " minutes"],
            ["Follow-ups", row.followups],
            ["Created", row.created],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <Reasons row={row} />
        <label className="status-edit">
          Workflow status
          <Select
            label="Workflow status"
            value={row.status}
            disabled={busy}
            onChange={(e) => status(e.target.value)}
          >
            {["New", "In progress", "Contacted"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export default function Enquiries({ data, open, add, pageSize }) {
  const [query, setQuery] = useState(""),
    [course, setCourse] = useState(""),
    [source, setSource] = useState(""),
    [band, setBand] = useState(""),
    [ascending, setAscending] = useState(false),
    [page, setPage] = useState(0);
  const rows = ordered(
    data.enquiries.filter(
      (r) =>
        (!course || r.course === course) &&
        (!source || r.source === source) &&
        (!band || priority(r.score) === band) &&
        [r.name, r.course, r.source].some((v) =>
          v.toLowerCase().includes(query.toLowerCase().trim()),
        ),
    ),
    ascending,
  );
  const pages = Math.max(1, Math.ceil(rows.length / pageSize)),
    active = Math.min(page, pages - 1),
    start = active * pageSize;
  function reset() {
    setQuery("");
    setCourse("");
    setSource("");
    setBand("");
    setPage(0);
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Enquiries</h1>
          <p>All student enquiries, prioritised by lead score.</p>
        </div>
        <button className="primary" onClick={add}>
          <Plus size={17} />
          Add enquiry
        </button>
      </header>
      <section className="card queue">
        <div className="filters">
          <label className="search">
            <Search size={17} />
            <input
              aria-label="Search enquiries"
              placeholder="Search by name, course or source…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          {[
            [course, setCourse, "All courses", data.courses],
            [source, setSource, "All sources", data.sources],
            [band, setBand, "All scores", ["High", "Medium", "Low"]],
          ].map(([v, set, label, opts]) => (
            <Select
              key={label}
              label={label}
              value={v}
              onChange={(e) => {
                set(e.target.value);
                setPage(0);
              }}
            >
              <option value="">{label}</option>
              {opts.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          ))}
        </div>
        {rows.length ? (
          <LeadTable
            rows={rows.slice(start, start + pageSize)}
            open={open}
            ascending={ascending}
            toggleSort={() => {
              setAscending(!ascending);
              setPage(0);
            }}
          />
        ) : (
          <div className="empty">
            <SearchX />
            <h3>No matching enquiries</h3>
            <button className="link-btn" onClick={reset}>
              Clear filters
            </button>
          </div>
        )}
        <footer className="pagination">
          <span>
            {rows.length
              ? "Showing " +
                fmt(start + 1) +
                "–" +
                fmt(Math.min(start + pageSize, rows.length)) +
                " of " +
                fmt(rows.length) +
                " enquiries"
              : "0 enquiries"}
          </span>
          <div>
            <button
              className="icon-btn"
              disabled={!active}
              onClick={() => setPage(active - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              {active + 1} / {pages}
            </span>
            <button
              className="icon-btn"
              disabled={active >= pages - 1}
              onClick={() => setPage(active + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </footer>
      </section>
    </>
  );
}
