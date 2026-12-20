import React, { useState } from "react";
import { useWeb3 } from "./Web3Context";
import { fundingPercent, projectProgress, sameAddress } from "./utils";
import { AppNav, Avatar, EmptyState, Modal, PageHeader, ProgressBar, StatCard } from "./UI";
import "./Styles/scholarfind.css";

export default function ScholarFund() {
  const { account, currentAccount, data, fundProject, busy, notify } = useWeb3();
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState("0.5");
  const projects = data.projects;

  const handleFund = async (event) => {
    event.preventDefault();
    if (!selected) return;
    try {
      await fundProject({ projectId: selected.id, amount: Number(amount) });
      setSelected(null);
      setAmount("0.5");
    } catch (error) {
      notify(error.message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Investor workspace"
        title="Fund scholars"
        subtitle="Back research proposals you believe in — including your own."
      />
      <AppNav role="investor" active="fund" />
      <div className="alert alert-info py-2 small">
        Projects you pitched are listed here too. You can add your own pledge to a project you created.
      </div>
      <div className="row g-3 mb-4">
        <div className="col-md-6"><StatCard label="Projects available" value={projects.length} icon="✎" /></div>
        <div className="col-md-6"><StatCard label="Total sought" value={`${projects.reduce((sum, p) => sum + p.goal, 0).toFixed(1)} CELO`} icon="◈" /></div>
      </div>

      {projects.length ? (
        <div className="row g-4">
          {projects.map((project) => (
            <div className="col-lg-6" key={project.id}>
              <div className="card h-100 border-0">
                <div className="card-body p-4">
                  <div className="d-flex gap-3 align-items-start">
                    <Avatar name={project.name} />
                    <div className="flex-grow-1">
                      <h5 className="mb-1">{project.name}</h5>
                      <span className="badge badge-sf-teal">{project.category}</span>
                      {sameAddress(project.owner, currentAccount) && (
                        <span className="badge badge-sf-gold ms-1">Your project</span>
                      )}
                    </div>
                  </div>
                  <p className="small text-muted mt-3">{project.description}</p>
                  <div className="mb-3"><ProgressBar value={fundingPercent(project)} label="Funding goal" /></div>
                  <div className="mb-3"><ProgressBar value={projectProgress(project)} label="Milestones" /></div>
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <span className="small text-muted">
                      <strong>{project.funded}</strong> / {project.goal} CELO
                    </span>
                    <button
                      className="btn btn-sf-gold btn-sm"
                      onClick={() => { setSelected(project); setAmount("0.5"); }}
                    >
                      Fund this project
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="Nothing to fund right now" text="New proposals will show up here as scholars pitch them." />
      )}

      {selected && (
        <Modal
          title={`Fund ${selected.name}`}
          onClose={() => setSelected(null)}
          size=""
          footer={
            <>
              <button className="btn btn-outline-secondary" type="button" onClick={() => setSelected(null)}>
                Cancel
              </button>
              <button className="btn btn-sf-gold" type="submit" form="fund-project-form" disabled={busy}>
                {busy ? "Funding…" : "Confirm pledge"}
              </button>
            </>
          }
        >
          <form id="fund-project-form" onSubmit={handleFund}>
            <p className="small text-muted">
              {selected.funded} of {selected.goal} CELO pledged so far. Every contribution is visible to the community.
            </p>
            <label className="form-label fw-semibold" htmlFor="fund-amount">Amount (CELO)</label>
            <input
              id="fund-amount"
              className="form-control"
              type="number"
              min="0.1"
              step="0.1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
            {!account && (
              <div className="alert alert-info small mt-3 mb-0">
                Demo pledge: no transaction will be sent.
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
