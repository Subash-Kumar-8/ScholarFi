import React from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { Avatar } from "./UI";
import "./Styles/App.css";

const FEATURES = [
  {
    icon: "✎",
    title: "Pitch your research",
    text: "Scholars publish detailed proposals with milestones, goals and a repository link.",
  },
  {
    icon: "◈",
    title: "Fund with confidence",
    text: "Investors support work they believe in using crypto on the Celo network.",
  },
  {
    icon: "▤",
    title: "Track real progress",
    text: "Milestones and funding are visible to everyone, so trust is built in.",
  },
  {
    icon: "◎",
    title: "Wallet-first access",
    text: "Your wallet is your identity. No passwords, no custodial accounts.",
  },
];

const STEPS = [
  { number: "01", title: "Connect your wallet", text: "Join as a scholar or investor in a few seconds." },
  { number: "02", title: "Pitch or discover", text: "Publish a proposal or browse research waiting for support." },
  { number: "03", title: "Fund & follow", text: "Back a project and watch milestones move from idea to impact." },
];

export default function ScholarFi() {
  const { data } = useWeb3();
  const projects = data.projects;
  const investments = data.investments;
  const totalFunded = projects.reduce((sum, project) => sum + project.funded, 0);

  return (
    <>
      <section className="sf-hero mb-5">
        <div className="row align-items-center position-relative" style={{ zIndex: 1 }}>
          <div className="col-lg-7">
            <span className="badge badge-sf-gold mb-3">Built on Celo · testnet</span>
            <h1 className="display-5 fw-bold">Fund research. Build the future.</h1>
            <p className="lead mt-3 mb-4">
              ScholarFi connects scholars with investors through transparent, milestone-based funding — all tracked on
              the blockchain.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Link className="btn btn-sf-gold btn-lg" to="/scholarJoin">
                Join as a scholar
              </Link>
              <Link className="btn btn-outline-light btn-lg" to="/investorJoin">
                Invest in research
              </Link>
            </div>
          </div>
          <div className="col-lg-5 d-none d-lg-block">
            <div className="card border-0 bg-white bg-opacity-10 text-white p-4 ms-auto" style={{ maxWidth: 380 }}>
              <div className="d-flex align-items-center gap-3 mb-3">
                <Avatar name="ScholarFi Community" size="lg" />
                <div>
                  <div className="fw-bold">Open research, together</div>
                  <div className="small text-white-50">Live demo statistics</div>
                </div>
              </div>
              <div className="row g-3 text-center">
                <div className="col-4">
                  <div className="h4 mb-0">{projects.length}</div>
                  <div className="small text-white-50">Projects</div>
                </div>
                <div className="col-4">
                  <div className="h4 mb-0">{investments.length}</div>
                  <div className="small text-white-50">Investments</div>
                </div>
                <div className="col-4">
                  <div className="h4 mb-0">{totalFunded.toFixed(1)}</div>
                  <div className="small text-white-50">CELO pledged</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mb-5">
        <div className="text-center mb-4">
          <div className="sf-stat-label mb-2">What you can do</div>
          <h2>Everything research funding should be</h2>
          <p className="sf-subtitle">A clear, honest flow from idea to impact.</p>
        </div>
        <div className="row g-4">
          {FEATURES.map((feature) => (
            <div className="col-md-6 col-lg-3" key={feature.title}>
              <div className="card h-100 border-0">
                <div className="card-body p-4">
                  <div className="sf-feature-icon">{feature.icon}</div>
                  <h5>{feature.title}</h5>
                  <p className="small text-muted mb-0">{feature.text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-5" id="how-it-works">
        <div className="card border-0">
          <div className="card-body p-4 p-lg-5">
            <div className="text-center mb-4">
              <div className="sf-stat-label mb-2">How it works</div>
              <h2>Three steps from idea to impact</h2>
            </div>
            <div className="row g-4">
              {STEPS.map((step) => (
                <div className="col-md-4" key={step.number}>
                  <div className="d-flex gap-3">
                    <span className="sf-feature-icon mb-0 flex-shrink-0">{step.number}</span>
                    <div>
                      <h5 className="mb-1">{step.title}</h5>
                      <p className="small text-muted mb-0">{step.text}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="text-center py-4">
        <h2>Ready to make research move?</h2>
        <p className="sf-subtitle mb-4">Join ScholarFi as a scholar or an investor — no password required.</p>
        <div className="d-flex justify-content-center flex-wrap gap-2">
          <Link className="btn btn-primary btn-lg" to="/scholarSignup">
            Create a scholar profile
          </Link>
          <Link className="btn btn-sf-gold btn-lg" to="/investorSignup">
            Create an investor profile
          </Link>
        </div>
        <div className="mt-4">
          <Link to="/terms" className="small">Read our terms →</Link>
        </div>
      </section>
    </>
  );
}
