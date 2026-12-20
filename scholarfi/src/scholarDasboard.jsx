import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { fundingPercent, projectProgress, sameAddress } from "./utils";
import { AppNav, Avatar, EmptyState, Modal, PageHeader, ProgressBar, StatCard } from "./UI";
import "./Styles/scholar-dasboard.css";

export default function ScholarDashboard() {
  const { account, currentAccount, profile, data, connect, busy, toggleMilestone, notify } = useWeb3();
  const [selected, setSelected] = useState(null);
  const projects = data.projects.filter((project) => sameAddress(project.owner, currentAccount));
  const totalFunded = projects.reduce((sum, project) => sum + project.funded, 0);
  const completed = projects.reduce(
    (sum, project) => sum + project.milestones.filter((milestone) => milestone.done).length,
    0
  );

  const handleToggle = async (milestoneId) => {
    try {
      const updated = await toggleMilestone({ projectId: selected.id, milestoneId });
      setSelected({ ...updated });
    } catch (error) {
      notify(error.message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Scholar workspace"
        title={`Welcome back, ${profile?.name || "Scholar"}`}
        subtitle="Here is the state of your research projects."
        actions={
          <>
            <Link className="btn btn-outline-primary" to="/scholarmetamask">Wallet</Link>
            <Link className="btn btn-sf-gold" to="/pitchproject">Pitch a project</Link>
          </>
        }
      />
      <AppNav role="scholar" active="dashboard" />

      {!account && (
        <div className="alert alert-info py-2 small">
          You are viewing demo data stored in this browser. Connect a wallet to link projects to your address.
        </div>
      )}

      <>
          <div className="row g-3 mb-4">
            <div className="col-md-4"><StatCard label="Active projects" value={projects.length} icon="✎" /></div>
            <div className="col-md-4"><StatCard label="CELO pledged" value={totalFunded.toFixed(1)} icon="◈" /></div>
            <div className="col-md-4"><StatCard label="Milestones done" value={completed} icon="✓" /></div>
          </div>

          <div className="row g-4">
            <div className="col-lg-8">
              <div className="card border-0 h-100">
                <div className="card-header d-flex justify-content-between align-items-center">
                  <span>Your current projects</span>
                  <Link to="/scholarproject" className="small">View all →</Link>
                </div>
                <div className="card-body p-4">
                  {projects.length ? (
                    <div className="list-group list-group-flush">
                      {projects.map((project) => (
                        <div className="list-group-item px-0 py-3" key={project.id}>
                          <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                            <div>
                              <h5 className="mb-1">{project.name}</h5>
                              <span className="badge badge-sf-teal">{project.category}</span>
                            </div>
                            <button className="btn btn-outline-primary btn-sm" onClick={() => setSelected(project)}>
                              Full details
                            </button>
                          </div>
                          <p className="small text-muted mt-2 mb-3">{project.description}</p>
                          <ProgressBar value={projectProgress(project)} label="Milestone progress" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="No projects yet"
                      text="Pitch your first research idea to start receiving support."
                      actionLabel="Pitch a project"
                      actionTo="/pitchproject"
                    />
                  )}
                </div>
              </div>
            </div>
            <div className="col-lg-4">
              <div className="card border-0 h-100">
                <div className="card-header">Your profile</div>
                <div className="card-body p-4 text-center">
                  <Avatar name={profile?.name || "Scholar"} size="lg" />
                  <h5 className="mt-3 mb-1">{profile?.name || "Scholar"}</h5>
                  <p className="small text-muted">{profile?.email || "No email on file"}</p>
                  <div className="sf-divider" />
                  <p className="small text-muted mb-0">
                    Keep your milestones up to date so investors can follow your progress.
                  </p>
                  {!profile && (
                    <button className="btn btn-primary btn-sm mt-3" onClick={() => connect("scholar")} disabled={busy}>
                      Create profile
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="card border-0 mt-4">
            <div className="card-header">Previous projects</div>
            <div className="card-body p-4">
              <EmptyState title="Nothing to show yet" text="Completed projects will appear here." />
            </div>
          </div>
      </>

      {selected && (
        <Modal
          title={selected.name}
          onClose={() => setSelected(null)}
          footer={<button className="btn btn-primary" onClick={() => setSelected(null)}>Close</button>}
        >
          <p>{selected.description}</p>
          <p className="small">
            <strong>Repository:</strong>{" "}
            <a href={selected.githubLink} target="_blank" rel="noreferrer">{selected.githubLink}</a>
          </p>
          <div className="mb-4">
            <ProgressBar value={fundingPercent(selected)} label="Funding goal reached" />
          </div>
          <h6>Milestones</h6>
          <div className="list-group list-group-flush">
            {selected.milestones.map((milestone) => (
              <div className="list-group-item px-0 d-flex justify-content-between align-items-center" key={milestone.id}>
                <span>
                  <span className={`me-2 ${milestone.done ? "text-success" : "text-muted"}`}>
                    {milestone.done ? "✓" : "○"}
                  </span>
                  {milestone.title}
                </span>
                <button className="btn btn-outline-secondary btn-sm" onClick={() => handleToggle(milestone.id)}>
                  {milestone.done ? "Mark open" : "Mark done"}
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
