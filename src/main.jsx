import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Building2,
  ChartColumnIncreasing,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Settings2,
  Sparkles,
  UsersRound,
  Zap,
} from "lucide-react";
import Overview from "./Overview";
import Enquiries, { Detail, Form } from "./Enquiries";
import Analytics from "./Analytics";
import { Dialog, request, Select } from "./shared";
import "./style.css";

const pages = [
  ["overview", "Overview", LayoutDashboard],
  ["enquiries", "Enquiries", UsersRound],
  ["score", "Score enquiry", Sparkles],
  ["analytics", "Analytics", ChartColumnIncreasing],
  ["model", "Model", FlaskConical],
];
function currentPage() {
  const page = window.location.hash.slice(1);
  return pages.some(([id]) => id === page) ? page : "overview";
}

function App() {
  const [page, setPage] = useState(currentPage),
    [data, setData] = useState(null),
    [error, setError] = useState("");
  const [mobile, setMobile] = useState(false),
    [dialog, setDialog] = useState(""),
    [selected, setSelected] = useState(null);
  const [size, setSize] = useState(
    () => Number(localStorage.getItem("leadscore-page-size")) || 10,
  );
  const [notice, setNotice] = useState("");
  async function load() {
    setError("");
    try {
      setData(await request("/api/workspace"));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
    const handle = () => {
      setPage(currentPage());
      setMobile(false);
      setDialog("");
      setSelected(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const go = (id) => {
    window.location.hash = id;
    setMobile(false);
  };
  const name = pages.find(([id]) => id === page)[1];
  const row = selected && data?.enquiries.find((r) => r.id === selected);
  return (
    <div className="app">
      {mobile && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={"sidebar" + (mobile ? " revealed" : "")}>
        <a href="#overview" className="brand">
          <span className="brand-mark">
            <Zap size={24} fill="currentColor" />
          </span>
          LeadScore
        </a>
        <div className="side-label">Workspace</div>
        <nav>
          {pages.map(([id, label, Icon]) => (
            <a
              key={id}
              href={"#" + id}
              onClick={() => setMobile(false)}
              aria-current={page === id ? "page" : undefined}
              className={page === id ? "active" : ""}
            >
              <Icon size={18} />
              {label}
              {page === id && <i />}
            </a>
          ))}
        </nav>
        <div className="side-bottom">
          <button
            className="settings-link"
            onClick={() => {
              setMobile(false);
              setDialog("settings");
            }}
          >
            <Settings2 size={18} />
            Settings
          </button>
          <div className="team">
            <span className="team-icon">
              <Building2 size={20} />
            </span>
            <div>
              <b>Admissions team</b>
              <small>Institute workspace</small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <div className="topbar">
          <div className="breadcrumbs">
            <button
              className="mobile-toggle icon-btn"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <PanelLeft className="desktop-icon" size={16} />
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{name}</b>
          </div>
          <span className="demo-chip">
            <i />
            Demo workspace
          </span>
        </div>
        <div className="content">
          {!data ? (
            <section className="card padded" role="status">
              {error ? (
                <>
                  <p className="error">{error}</p>
                  <button className="link-btn" onClick={load}>
                    Retry connection
                  </button>
                </>
              ) : (
                "Loading admissions workspace…"
              )}
            </section>
          ) : page === "overview" ? (
            <Overview data={data} go={go} open={setSelected} />
          ) : page === "enquiries" ? (
            <Enquiries
              data={data}
              open={setSelected}
              add={() => setDialog("add")}
              pageSize={size}
            />
          ) : page === "score" ? (
            <>
              <header className="page-heading">
                <div>
                  <h1>Score an enquiry</h1>
                  <p>
                    Estimate enrolment likelihood and plan your next follow-up.
                  </p>
                </div>
              </header>
              <Form data={data} />
            </>
          ) : (
            <Analytics data={data} modelPage={page === "model"} />
          )}
        </div>
      </main>
      {dialog === "settings" && (
        <Dialog title="Workspace settings" close={() => setDialog("")}>
          <div className="detail">
            <label className="status-edit">
              Enquiries per page
              <Select
                label="Enquiries per page"
                value={size}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSize(v);
                  localStorage.setItem("leadscore-page-size", v);
                }}
              >
                {[5, 10, 20, 50].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </label>
            <p className="body-copy">
              This preference is saved in this browser.
            </p>
          </div>
        </Dialog>
      )}
      {dialog === "add" && data && (
        <Dialog title="Add enquiry" close={() => setDialog("")}>
          <Form
            adding
            data={data}
            done={(r) => {
              setData((prev) => ({
                ...prev,
                enquiries: [...prev.enquiries, r],
              }));
              setDialog("");
              setSelected(r.id);
              setNotice("Enquiry added");
            }}
          />
        </Dialog>
      )}
      {row && (
        <Detail
          row={row}
          close={() => setSelected(null)}
          update={(next) =>
            setData((prev) => ({
              ...prev,
              enquiries: prev.enquiries.map((r) =>
                r.id === next.id ? next : r,
              ),
            }))
          }
        />
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
