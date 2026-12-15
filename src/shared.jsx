import React, { useEffect, useRef } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  Globe2,
  Instagram,
  Mail,
  Megaphone,
  Phone,
  Store,
  Tent,
  Users,
  X,
} from "lucide-react";

export const fmt = (n) => n.toLocaleString("en-US");
export const pct = (n) => (n == null ? "—" : (n * 100).toFixed(1) + "%");
export const priority = (n) => (n >= 75 ? "High" : n >= 45 ? "Medium" : "Low");
export const ordered = (rows, ascending = false) =>
  [...rows].sort(
    (a, b) =>
      (ascending ? a.score - b.score : b.score - a.score) || b.id - a.id,
  );
export const sources = {
  Instagram,
  Referral: Users,
  Website: Globe2,
  "Google Ads": Megaphone,
  "Walk-in": Store,
  "Education Fair": Tent,
};
export const tones = ["violet", "mint", "blue", "amber", "rose"];

export async function request(path, method = "GET", data) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: data ? { "Content-Type": "application/json" } : {},
      body: JSON.stringify(data),
    });
  } catch {
    throw new Error(
      "Could not reach LeadScore. Check the connection and try again.",
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = Array.isArray(body.detail)
      ? body.detail
          .map((e) => e.loc.slice(1).join(".") + " — " + e.msg)
          .join(" · ")
      : body.detail;
    throw new Error(detail || "The request failed. Please try again.");
  }
  return res.json();
}

export function Select({ label, children, icon: Icon, ...props }) {
  return (
    <span className={"select-wrap" + (Icon ? " with-icon" : "")}>
      {Icon && <Icon size={15} className="select-icon" />}
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={14} className="chevron" />
    </span>
  );
}

export function Avatar({ row }) {
  return (
    <span className={"avatar " + tones[row.id % tones.length]}>
      {row.name
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join("")}
    </span>
  );
}

export function Action({ value }) {
  const Icon =
    value === "Call today"
      ? Phone
      : value === "Send fee details"
        ? Mail
        : CalendarClock;
  return (
    <span className="action">
      <Icon size={14} />
      {value}
    </span>
  );
}

export function Metric({ title, value, icon: Icon, tone, children }) {
  return (
    <article className={"metric " + tone}>
      <div className="metric-top">
        <span className="metric-icon">
          <Icon size={20} />
        </span>
        {children}
      </div>
      <strong>{value}</strong>
      <span className="metric-label">{title}</span>
    </article>
  );
}

export function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const target = ref.current;
    target.showModal();
    return () => target.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="dialog-head">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-btn" onClick={close} aria-label="Close">
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function LeadTable({ rows, open, ascending, toggleSort }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {[
              "Student name",
              "Course",
              "Source",
              "Lead score",
              "Next action",
              "Status",
              "",
            ].map((h, i) => (
              <th
                key={i}
                scope="col"
                aria-sort={
                  h === "Lead score" && toggleSort
                    ? ascending
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {h === "Lead score" && toggleSort ? (
                  <button
                    className="score-sort"
                    onClick={toggleSort}
                    aria-label="Sort by lead score"
                  >
                    {h} {ascending ? "↑" : "↓"}
                  </button>
                ) : (
                  h
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const Source = sources[row.source] || Globe2;
            return (
              <tr key={row.id} onClick={() => open(row.id)}>
                <td>
                  <button className="student">
                    <Avatar row={row} />
                    <b>{row.name}</b>
                  </button>
                </td>
                <td>{row.course}</td>
                <td>
                  <span className="channel">
                    <Source size={15} />
                    {row.source}
                  </span>
                </td>
                <td>
                  <span
                    className={"score " + priority(row.score).toLowerCase()}
                  >
                    {row.score}
                  </span>
                </td>
                <td>
                  <Action value={row.next_action} />
                </td>
                <td>
                  <span
                    className={
                      "status s-" + row.status.split(" ")[0].toLowerCase()
                    }
                  >
                    {row.status}
                  </span>
                </td>
                <td>
                  <ArrowUpRight size={14} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
