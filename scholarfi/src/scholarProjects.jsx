import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { fundingPercent, projectProgress, sameAddress } from "./utils";
import { AppNav, EmptyState, Modal, PageHeader, ProgressBar, StatCard } from "./UI";
import "./Styles/scholar-project.css";

export default function Projects() {
  const { account, currentAccount, profile, data, toggleMilestone, notify } = useWeb3();
  const [selected, setSelected] = useState(null);
  const projects = data.projects.filter((project) => sameAddress(project.owner, currentAccount));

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
        title="My projects"
        subtitle={`Research proposals by ${profile?.name || "you"}.`}
        actions={<Link className="btn btn-sf-gold" to="/pitchproject">Pitch new project</Link>}
      />
      <AppNav role="scholar" active="projects" />

      {!account && (
        <div className="alert alert-info py-2 small">
          These projects are saved in demo mode. Connect a wallet to attach them to your address.
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-md-6"><StatCard label="Total projects" value={projects.length} icon="✎" /></div>
        <div className="col-md-6"><StatCard label="CELO pledged" value={projects.reduce((sum, p) => sum + p.funded, 0).toFixed(1)} icon="◈" /></div>
      </div>

      {projects.length ? (
        <div className="row g-4">
          {projects.map((project) => (
            <div className="col-lg-6" key={project.id}>
              <div className="card h-100 border-0">
                <div className="card-body p-4">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <h5 className="mb-1">{project.name}</h5>
                    <span className="badge badge-sf-teal">{project.category}</span>
                  </div>
                  <p className="small text-muted">{project.description}</p>
                  <div className="mb-3"><ProgressBar value={projectProgress(project)} label="Milestones" /></div>
                  <div className="mb-3"><ProgressBar value={fundingPercent(project)} label="Funding goal" /></div>
                  <button className="btn btn-outline-primary btn-sm" onClick={() => setSelected(project)}>
                    See full details
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No projects yet"
          text="Pitch a research proposal to start building your track record."
          actionLabel="Pitch a project"
          actionTo="/pitchproject"
        />
      )}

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
          <div className="mb-4"><ProgressBar value={fundingPercent(selected)} label="Funding goal reached" /></div>
          <h6>Milestones</h6>
          <div className="list-group list-group-flush">
            {selected.milestones.map((milestone) => (
              <div className="list-group-item px-0 d-flex justify-content-between align-items-center" key={milestone.id}>
                <span>{milestone.done ? "✓" : "○"} {milestone.title}</span>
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
