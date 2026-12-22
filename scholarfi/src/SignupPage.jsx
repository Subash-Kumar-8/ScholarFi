import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { Avatar, PageHeader } from "./UI";
import "./Styles/scholarSignup.css";

const COPY = {
  scholar: {
    eyebrow: "Scholar onboarding · step 2 of 2",
    title: "Create your scholar profile",
    updateTitle: "Update your scholar profile",
    subtitle: "Tell the community who you are. Your wallet is your sign-in.",
    dashboard: "/scholarDashboard",
    otherTo: "/investorSignup",
    otherText: "Create an investor profile instead",
  },
  investor: {
    eyebrow: "Investor onboarding · step 2 of 2",
    title: "Create your investor profile",
    updateTitle: "Update your investor profile",
    subtitle: "Set up your profile to start funding research on Celo.",
    dashboard: "/investordashboard",
    otherTo: "/scholarSignup",
    otherText: "Create a scholar profile instead",
  },
};

export default function SignupPage({ role = "scholar" }) {
  const copy = COPY[role];
  const navigate = useNavigate();
  const { currentAccount, profile, busy, connect, signup, notify } = useWeb3();
  const [form, setForm] = useState({
    name: profile?.name || "",
    email: profile?.email || "",
    terms: Boolean(profile),
  });
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!profile) return;
    setForm((previous) => ({
      ...previous,
      name: previous.name || profile.name || "",
      email: previous.email || profile.email || "",
      terms: true,
    }));
  }, [profile]);

  const handleChange = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((previous) => ({ ...previous, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    try {
      await signup({ name: form.name.trim(), email: form.email.trim(), role, terms: form.terms });
      navigate(copy.dashboard);
    } catch (error) {
      const message = error?.message || "Your profile could not be saved. Please try again.";
      setFormError(message);
      notify(message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={copy.eyebrow}
        title={profile ? copy.updateTitle : copy.title}
        subtitle={copy.subtitle}
      />
      <div className="row justify-content-center">
        <div className="col-lg-7 col-xl-6">
          <div className="card border-0">
            <div className="card-body p-4 p-lg-5">
              <div className="d-flex align-items-center gap-3 mb-4">
                <Avatar name={form.name || role} size="lg" />
                <div>
                  <h5 className="mb-1">Profile details</h5>
                  <span className="sf-stat-label">{role === "scholar" ? "Scholar" : "Investor"} account</span>
                </div>
              </div>

              <div className="alert alert-info py-2 small">
                <strong>Wallet-first sign-in.</strong> ScholarFi never stores a password. We only use your wallet address and
                the details below.
              </div>

              {!currentAccount && (
                <div className="alert alert-warning d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
                  <span className="small mb-0">Connect a wallet before creating your profile.</span>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={() => connect(role)}
                    disabled={busy}
                  >
                    {busy ? "Connecting…" : "Connect wallet"}
                  </button>
                </div>
              )}

              {formError && <div className="alert alert-danger py-2 small">{formError}</div>}

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="signup-name">Full name</label>
                  <input
                    id="signup-name"
                    className="form-control"
                    name="name"
                    type="text"
                    placeholder="Your name"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="signup-email">Email address</label>
                  <input
                    id="signup-email"
                    className="form-control"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-check mb-4">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="signup-terms"
                    name="terms"
                    checked={form.terms}
                    onChange={handleChange}
                    required
                  />
                  <label className="form-check-label small" htmlFor="signup-terms">
                    I agree to the <Link to="/terms">Terms &amp; conditions</Link>.
                  </label>
                </div>
                <button className="btn btn-sf-gold w-100" type="submit" disabled={busy || !currentAccount}>
                  {busy ? "Saving…" : profile ? "Save profile" : "Create profile"}
                </button>
              </form>

              <div className="sf-divider" />
              <p className="small text-muted mb-0">
                Need a different role?{" "}
                <Link to={copy.otherTo}>{copy.otherText}</Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
