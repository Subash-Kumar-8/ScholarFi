import React, { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { NAV_ITEMS } from "./UI";

function Brand() {
  return (
    <Link className="navbar-brand d-flex align-items-center gap-2 fw-bold" to="/">
      <span
        className="d-inline-flex align-items-center justify-content-center rounded-circle bg-warning text-dark fw-bold"
        style={{ width: 34, height: 34 }}
      >
        S
      </span>
      ScholarFi
    </Link>
  );
}

export default function AppShell() {
  const { account, role, profile, mode, toast, clearToast, disconnect, apiStatus, busy, cancelRequest } = useWeb3();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const items = NAV_ITEMS[role] || NAV_ITEMS.public;
  const short = account ? `${account.slice(0, 6)}…${account.slice(-4)}` : "";

  useEffect(() => {
    setExpanded(false);
    cancelRequest();
  }, [location.pathname, cancelRequest]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(clearToast, 5500);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  const dashboardPath = role === "investor" ? "/investordashboard" : "/scholarDashboard";

  return (
    <div className="d-flex flex-column min-vh-100">
      <nav className="navbar navbar-expand-lg sf-navbar py-2">
        <div className="container-xl">
          <Brand />
          <button
            className="navbar-toggler border-0"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            <span className="navbar-toggler-icon" />
          </button>
          <div className={`collapse navbar-collapse ${expanded ? "show" : ""}`}>
            <ul className="navbar-nav me-auto mb-2 mb-lg-0">
              {items.map((item) => (
                <li className="nav-item" key={item.key}>
                  <Link
                    className={`nav-link ${location.pathname === item.to ? "active" : ""}`}
                    to={item.to}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              {account ? (
                <>
                  <span className="sf-wallet-chip">
                    {profile?.name || short} · {mode === "chain" ? "Sepolia" : "Demo"}
                  </span>
                  <div className="btn-group">
                    <Link className="btn btn-sf-gold btn-sm" to={dashboardPath}>
                      Dashboard
                    </Link>
                    <button className="btn btn-outline-light btn-sm" type="button" onClick={disconnect}>
                      Sign out
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Link className="btn btn-outline-light btn-sm" to="/scholarJoin">
                    Scholar
                  </Link>
                  <Link className="btn btn-sf-gold btn-sm" to="/investorJoin">
                    Investor
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="container-xl py-4 flex-grow-1">
        {account && !profile && (
          <div className="alert alert-warning py-2 small mb-4">
            Your wallet is connected, but your profile is not complete.{" "}
            <Link className="fw-semibold" to={role === "investor" ? "/investorSignup" : "/scholarSignup"}>
              Create your profile →
            </Link>
          </div>
        )}
        {busy && apiStatus && (
          <div className="alert alert-info d-flex align-items-center gap-3 mb-4" role="status" aria-live="polite">
            <div className="spinner-border spinner-border-sm flex-shrink-0" aria-hidden="true" />
            <span className="flex-grow-1">{apiStatus.message}</span>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={cancelRequest}>
              Cancel
            </button>
          </div>
        )}
        <Outlet />
      </main>

      <footer className="sf-footer">
        <div className="container-xl">
          <div className="row gy-3">
            <div className="col-md-6">
              <h5 className="text-white">ScholarFi</h5>
              <p className="mb-0 small">Transparent research funding, built on Celo.</p>
            </div>
            <div className="col-md-3">
              <h6 className="text-white">Get started</h6>
              <ul className="list-unstyled small mb-0">
                <li><Link to="/scholarJoin">Join as a scholar</Link></li>
                <li><Link to="/investorJoin">Join as an investor</Link></li>
              </ul>
            </div>
            <div className="col-md-3">
              <h6 className="text-white">Resources</h6>
              <ul className="list-unstyled small mb-0">
                <li><Link to="/terms">Terms &amp; conditions</Link></li>
                <li><a href="https://celo.org" target="_blank" rel="noreferrer">About Celo</a></li>
              </ul>
            </div>
          </div>
          <div className="sf-divider mt-4 mb-3" />
          <div className="small d-flex flex-wrap justify-content-between gap-2">
            <span>© {new Date().getFullYear()} ScholarFi. Built for open research.</span>
            <span>Wallet-first sign-in · No passwords stored</span>
          </div>
        </div>
      </footer>

      {toast && (
        <div className={`sf-toast alert alert-${toast.variant} py-2 px-3`} role="status">
          <div className="d-flex align-items-start justify-content-between gap-3">
            <span>{toast.message}</span>
            <button type="button" className="btn-close btn-close-sm" aria-label="Close" onClick={clearToast} />
          </div>
        </div>
      )}
    </div>
  );
}
