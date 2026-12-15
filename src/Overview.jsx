import React, { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Crosshair,
  Flame,
  Users,
} from "lucide-react";
import { fmt, LeadTable, Metric, ordered, pct, Select } from "./shared";

const BINS = ["0–20", "21–40", "41–60", "61–80", "81–100"];
const bin = (n) => Math.max(0, Math.ceil(n / 20) - 1);

function Distribution({ rows }) {
  const [focus, setFocus] = useState(null);
  const counts = [0, 0, 0, 0, 0];
  rows.forEach((r) => counts[bin(r.score)]++);
  const step = Math.max(1, Math.ceil(Math.max(...counts) / 4 / 25) * 25);
  const coords = counts.map((v, i) => [
    56 + i * 111,
    172 - (v / (step * 4)) * 144,
  ]);
  const path = coords.reduce((d, [x, y], i) => {
    if (i === 0) return "M" + x + " " + y;
    const [px, py] = coords[i - 1],
      mid = (x + px) / 2;
    return d + " C" + mid + " " + py + " " + mid + " " + y + " " + x + " " + y;
  }, "");
  return (
    <section className="card chart-card">
      <div className="card-heading">
        <div>
          <h2>Enquiries by lead score</h2>
          <p>Distribution across score ranges</p>
        </div>
        <span className="chart-key">
          <i />
          Enquiries
        </span>
      </div>
      <svg
        viewBox="0 0 540 205"
        className="distribution"
        role="img"
        aria-label={BINS.map(
          (b, i) => b + ": " + counts[i] + " enquiries",
        ).join(", ")}
      >
        <defs>
          <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9365f6" stopOpacity=".35" />
            <stop offset="100%" stopColor="#9365f6" stopOpacity=".025" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1="40"
              x2="515"
              y1={172 - i * 36}
              y2={172 - i * 36}
              stroke="#eae8f1"
              strokeDasharray="3 4"
            />
            <text x="27" y={176 - i * 36} textAnchor="end">
              {i * step}
            </text>
          </g>
        ))}
        <path d={path + " L500 172 L56 172 Z"} fill="url(#wash)" />
        <path d={path} stroke="#7950dc" strokeWidth="3" fill="none" />
        {coords.map(([x, y], i) => (
          <g
            key={i}
            tabIndex="0"
            onFocus={() => setFocus(i)}
            onBlur={() => setFocus(null)}
            onMouseEnter={() => setFocus(i)}
            onMouseLeave={() => setFocus(null)}
          >
            <rect x={x - 37} width="74" y="0" height="180" fill="transparent" />
            <circle
              cx={x}
              cy={y}
              r={focus === i ? 5 : 3.5}
              fill="white"
              stroke="#7950dc"
              strokeWidth="2"
            />
            <text x={x} y="197" textAnchor="middle">
              {BINS[i]}
            </text>
          </g>
        ))}
        {focus !== null && (
          <g
            pointerEvents="none"
            transform={
              "translate(" +
              coords[focus][0] +
              " " +
              Math.max(20, coords[focus][1] - 12) +
              ")"
            }
          >
            <rect
              x="-32"
              y="-18"
              width="64"
              height="23"
              rx="6"
              fill="#382856"
            />
            <text textAnchor="middle" y="-3" style={{ fill: "white" }}>
              {fmt(counts[focus])}
            </text>
          </g>
        )}
      </svg>
    </section>
  );
}

function Outcome({ rows }) {
  const known = rows.filter((r) => r.joined !== null);
  const joined = known.filter((r) => r.joined).length;
  const ratio = known.length ? joined / known.length : null;
  return (
    <section className="card chart-card outcome">
      <div className="card-heading">
        <div>
          <h2>Enquiry outcome</h2>
          <p>Enrolment among known outcomes</p>
        </div>
      </div>
      <div className="outcome-body">
        <div className="donut" style={{ "--arc": (ratio || 0) * 360 + "deg" }}>
          <div>
            <strong>{pct(ratio)}</strong>
            <small>Joined</small>
          </div>
        </div>
        <div className="legend">
          {[
            ["Joined", joined],
            ["Not joined", known.length - joined],
          ].map(([name, num], i) => (
            <div key={name}>
              <span>
                <i className={i ? "pale" : ""} />
                {name}
              </span>
              <b>{fmt(num)}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Overview({ data, open, go }) {
  const [period, setPeriod] = useState("All time");
  const days = period === "Last 7 days" ? 7 : 30;
  const rows = data.enquiries.filter(
    (r) =>
      period === "All time" ||
      Date.parse(data.today) - Date.parse(r.created) < days * 86400000,
  );
  const known = rows.filter((r) => r.joined !== null);
  const high = rows.filter((r) => r.score >= 75);
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Overview</h1>
          <p>Lead insights and enquiry performance at a glance.</p>
        </div>
        <Select
          label="Overview date range"
          icon={CalendarDays}
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          {["All time", "Last 30 days", "Last 7 days"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </header>
      <div className="metrics">
        <Metric
          title="Total enquiries"
          value={fmt(rows.length)}
          icon={Users}
          tone="violet"
        />
        <Metric
          title="Conversion rate"
          value={pct(
            known.length
              ? known.filter((r) => r.joined).length / known.length
              : null,
          )}
          icon={Crosshair}
          tone="mint"
        />
        <Metric
          title="Avg. lead score"
          value={
            rows.length
              ? Math.round(rows.reduce((n, r) => n + r.score, 0) / rows.length)
              : "—"
          }
          icon={ChartNoAxesColumnIncreasing}
          tone="blue"
        />
        <Metric
          title="High-priority leads"
          value={fmt(high.length)}
          icon={Flame}
          tone="amber"
        />
      </div>
      <div className="charts">
        <Distribution rows={rows} />
        <Outcome rows={rows} />
      </div>
      <section className="card queue">
        <div className="card-heading">
          <div>
            <h2>Priority enquiries</h2>
            <p>The highest-scoring enquiries in this period</p>
          </div>
          <button className="link-btn" onClick={() => go("enquiries")}>
            View enquiries <ArrowRight size={15} />
          </button>
        </div>
        {rows.length ? (
          <LeadTable rows={ordered(rows).slice(0, 5)} open={open} />
        ) : (
          <div className="empty">
            <BarChart3 /> No enquiries in this period.
          </div>
        )}
      </section>
    </>
  );
}
