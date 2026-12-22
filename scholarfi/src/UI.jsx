import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { shortAddress } from "./utils";

export const NAV_ITEMS = {
  scholar: [
    { key: "dashboard", label: "Dashboard", to: "/scholarDashboard" },
    { key: "profile", label: "Profile", to: "/scholarSignup" },
    { key: "projects", label: "My Projects", to: "/scholarproject" },
    { key: "investors", label: "Find Investors", to: "/findinvestor" },
    { key: "wallet", label: "Wallet", to: "/scholarmetamask" },
  ],
  investor: [
    { key: "dashboard", label: "Dashboard", to: "/investordashboard" },
    { key: "profile", label: "Profile", to: "/investorSignup" },
    { key: "investments", label: "Invested Projects", to: "/investedprojects" },
    { key: "fund", label: "Fund Scholars", to: "/fundscholar" },
    { key: "wallet", label: "Wallet", to: "/investormetamask" },
  ],
  public: [
    { key: "home", label: "Home", to: "/" },
    { key: "terms", label: "Terms", to: "/terms" },
  ],
};

export function AppNav({ role, active }) {
  const items = NAV_ITEMS[role] || NAV_ITEMS.public;
  return (
    <ul className="nav nav-pills gap-2 mb-4 flex-wrap">
      {items.map((item) => (
        <li className="nav-item" key={item.key}>
          <Link className={`nav-link ${active === item.key ? "active" : ""}`} to={item.to}>
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-end gap-3 mb-4">
      <div>
        {eyebrow && <div className="sf-stat-label mb-2">{eyebrow}</div>}
        <h1 className="sf-page-title">{title}</h1>
        {subtitle && <p className="sf-subtitle mb-0">{subtitle}</p>}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon }) {
  return (
    <div className="card h-100 border-0">
      <div className="card-body d-flex align-items-center gap-3">
        <div className="sf-feature-icon mb-0 flex-shrink-0">{icon || "◆"}</div>
        <div>
          <div className="sf-stat-label">{label}</div>
          <div className="sf-stat-value">{value}</div>
          {hint && <div className="small text-muted">{hint}</div>}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, text, actionLabel, actionTo }) {
  return (
    <div className="sf-empty">
      <div className="display-6 mb-2">◇</div>
      <h5 className="mb-1">{title}</h5>
      <p className="mb-3">{text}</p>
      {actionLabel && actionTo && (
        <Link className="btn btn-outline-primary btn-sm" to={actionTo}>
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function ProgressBar({ value, label }) {
  const safeValue = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div>
      {label && (
        <div className="d-flex justify-content-between sf-progress-label mb-1">
          <span>{label}</span>
          <span>{safeValue}%</span>
        </div>
      )}
      <div className="progress" role="progressbar" aria-valuenow={safeValue} aria-valuemin="0" aria-valuemax="100">
        <div className="progress-bar" style={{ width: `${safeValue}%` }} />
      </div>
    </div>
  );
}

export function Avatar({ name, size = "md" }) {
  const initials = (name || "SF")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={`sf-avatar ${size === "lg" ? "sf-avatar-lg" : ""} d-inline-grid place-items-center fw-bold text-primary`}
      style={{ display: "inline-grid", placeItems: "center" }}
      aria-label={name || "ScholarFi user"}
    >
      {initials}
    </span>
  );
}

export function ProfileCard({ profile, role = "scholar", account }) {
  const label = role === "scholar" ? "Scholar" : "Investor";
  const profilePath = role === "scholar" ? "/scholarSignup" : "/investorSignup";
  return (
    <div className="card border-0 h-100">
      <div className="card-header">Your profile</div>
      <div className="card-body p-4 text-center">
        <Avatar name={profile?.name || label} size="lg" />
        <h5 className="mt-3 mb-1">{profile?.name || `No ${label.toLowerCase()} profile yet`}</h5>
        <p className="small text-muted mb-2">{profile?.email || "Add your name and email to complete your profile."}</p>
        {account && <p className="small text-muted mb-3">{shortAddress(account)}</p>}
        <div className="sf-divider" />
        <Link className="btn btn-primary btn-sm mt-3" to={profilePath}>
          {profile ? "Edit profile" : "Create profile"}
        </Link>
      </div>
    </div>
  );
}

export function StatusBadge({ mode }) {
  return mode === "chain" ? (
    <span className="badge badge-sf-teal">Celo Sepolia</span>
  ) : (
    <span className="badge badge-sf-gold">Demo mode</span>
  );
}

export function Modal({ title, onClose, children, footer, size = "modal-lg" }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("modal-open");
    };
  }, [onClose]);

  return (
    <div className="modal show d-block" tabIndex="-1" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-backdrop show" onClick={onClose} style={{ zIndex: 1040 }} />
      <div className={`modal-dialog modal-dialog-centered ${size}`} style={{ position: "relative", zIndex: 1055 }}>
        <div className="modal-content border-0">
          <div className="modal-header">
            <h5 className="modal-title">{title}</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body p-4">{children}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
