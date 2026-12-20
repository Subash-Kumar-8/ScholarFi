import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { sameAddress } from "./utils";
import { Avatar, PageHeader } from "./UI";
import "./Styles/CreateWallet.css";

const CONTENT = {
  scholar: {
    eyebrow: "Scholar onboarding · step 1 of 2",
    title: "Share your research with the world",
    subtitle: "Connect a wallet to create your scholar profile and pitch your project.",
    benefits: [
      "Create a detailed research proposal on-chain",
      "Track milestones and progress transparently",
      "Request funding from a global investor network",
    ],
    next: "/scholarSignup",
    dashboard: "/scholarDashboard",
    otherLabel: "Ready to fund research instead?",
    otherTo: "/investorJoin",
    otherText: "Join as an investor",
  },
  investor: {
    eyebrow: "Investor onboarding · step 1 of 2",
    title: "Back the next breakthrough",
    subtitle: "Connect a wallet to discover scholars, fund projects and follow their progress.",
    benefits: [
      "Browse verified research proposals",
      "Fund promising scholars with crypto",
      "Follow milestone progress in real time",
    ],
    next: "/investorSignup",
    dashboard: "/investordashboard",
    otherLabel: "Need funding for your own research?",
    otherTo: "/scholarJoin",
    otherText: "Join as a scholar",
  },
};

export default function JoinPage({ role = "scholar" }) {
  const content = CONTENT[role];
  const navigate = useNavigate();
  const { connect, busy, mode, account, data } = useWeb3();

  const handleConnect = async () => {
    const result = await connect(role);
    if (!result.ok) return;
    const registered = data.users.some((user) => sameAddress(user.address, result.account));
    navigate(registered ? content.dashboard : content.next);
  };

  return (
    <>
      <PageHeader eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
      <div className="row g-4 align-items-stretch">
        <div className="col-lg-7">
          <div className="card h-100 border-0">
            <div className="card-body p-4 p-lg-5">
              <div className="d-flex align-items-center gap-3 mb-4">
                <Avatar name={role === "scholar" ? "Scholar" : "Investor"} size="lg" />
                <div>
                  <h5 className="mb-1">{role === "scholar" ? "Scholar account" : "Investor account"}</h5>
                  <span className="sf-stat-label">Wallet-first identity · no password required</span>
                </div>
              </div>
              <div className="list-group list-group-flush">
                {content.benefits.map((benefit) => (
                  <div className="list-group-item px-0 d-flex gap-3" key={benefit}>
                    <span className="sf-feature-icon mb-0 flex-shrink-0" style={{ width: 32, height: 32, fontSize: "0.9rem" }}>
                      ✓
                    </span>
                    <span className="align-self-center">{benefit}</span>
                  </div>
                ))}
              </div>
              <div className="sf-divider" />
              <p className="small text-muted mb-0">
                ScholarFi runs on the Celo Sepolia testnet. Without MetaMask, the app lets you explore in demo mode with
                browser-local data.
              </p>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100 border-0 bg-white">
            <div className="card-body p-4 p-lg-5 text-center">
              <div className="sf-feature-icon mx-auto" style={{ width: 64, height: 64, fontSize: "1.8rem" }}>
                ◈
              </div>
              <h4 className="mt-3">Connect your wallet</h4>
              <p className="sf-subtitle">
                MetaMask keeps your identity and funds in your hands. ScholarFi never asks for a password or private key.
              </p>
              <button className="btn btn-sf-gold w-100 mt-2" type="button" onClick={handleConnect} disabled={busy}>
                {busy ? "Connecting…" : account ? "Continue with connected wallet" : "Connect MetaMask"}
              </button>
              <div className="d-flex justify-content-center gap-2 mt-3 flex-wrap">
                <span className="badge badge-sf-teal">Celo Sepolia</span>
                <span className="badge badge-sf-gold">{mode === "chain" ? "Wallet mode" : "Demo available"}</span>
              </div>
              <div className="sf-divider" />
              <p className="small text-muted mb-1">{content.otherLabel}</p>
              <Link to={content.otherTo} className="fw-semibold">
                {content.otherText} →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
