import React from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "./UI";

const SECTIONS = [
  {
    title: "1. Introduction",
    body: "ScholarFi is a demonstration platform that connects scholars with supporters of research. By using the app you agree to these terms and to use the service responsibly.",
  },
  {
    title: "2. Your wallet is your identity",
    body: "Access is based on the wallet address you connect. ScholarFi does not ask for passwords or private keys and never stores them. You are responsible for securing your wallet and for every transaction you approve in MetaMask.",
  },
  {
    title: "3. Demo mode and on-chain mode",
    body: "When no wallet is available, ScholarFi runs in demo mode: profiles, projects, pledges and messages are stored only in your browser. When contracts are configured and a wallet is connected, actions are submitted to the Celo Sepolia testnet. Testnet CELO has no monetary value.",
  },
  {
    title: "4. Research proposals",
    body: "Scholars are responsible for the accuracy of the proposals and repository links they submit. Investors should perform their own diligence before funding any project. Milestone progress is supplied by scholars and is not independently verified by ScholarFi.",
  },
  {
    title: "5. Funding and refunds",
    body: "Pledges made on-chain are final transactions recorded on the blockchain and generally cannot be reversed. In demo mode, data can be cleared from browser storage at any time.",
  },
  {
    title: "6. Privacy",
    body: "Avoid publishing sensitive personal information in profiles or project descriptions. On-chain data is permanent and publicly visible. In demo mode your details remain in your browser only.",
  },
  {
    title: "7. Changes to these terms",
    body: "These terms may be updated as the platform evolves. Continued use of ScholarFi after an update means you accept the revised terms.",
  },
];

export default function Terms() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Terms & conditions"
        subtitle="Please read these terms before using ScholarFi."
      />
      <div className="row justify-content-center">
        <div className="col-lg-9">
          <div className="card border-0">
            <div className="card-body p-4 p-lg-5 sf-terms">
              <p className="lead">Last updated: {new Date().getFullYear()}</p>
              {SECTIONS.map((section) => (
                <section key={section.title}>
                  <h2>{section.title}</h2>
                  <p>{section.body}</p>
                </section>
              ))}
              <div className="sf-divider" />
              <p className="small mb-0">
                Questions? Return to the <Link to="/">home page</Link> or connect with the community through the app.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
