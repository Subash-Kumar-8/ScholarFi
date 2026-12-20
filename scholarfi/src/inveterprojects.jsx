import React from "react";
import { Link } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { fundingPercent, projectProgress, sameAddress } from "./utils";
import { AppNav, EmptyState, PageHeader, ProgressBar, StatCard } from "./UI";
import "./Styles/investerprojects.css";

export default function InvesterProjects() {
  const { currentAccount, data } = useWeb3();
  const investments = data.investments.filter((item) => sameAddress(item.investor, currentAccount));
  const total = investments.reduce((sum, item) => sum + item.amount, 0);

  return (
    <>
      <PageHeader
        eyebrow="Investor workspace"
        title="Invested projects"
        subtitle="Every project you have supported and how it is progressing."
        actions={<Link className="btn btn-sf-gold" to="/fundscholar">Fund more scholars</Link>}
      />
      <AppNav role="investor" active="investments" />

      <div className="row g-3 mb-4">
        <div className="col-md-6"><StatCard label="Projects backed" value={investments.length} icon="✎" /></div>
        <div className="col-md-6"><StatCard label="Total invested" value={`${total.toFixed(1)} CELO`} icon="◈" /></div>
      </div>

      {investments.length ? (
        <div className="row g-4">
          {investments.map((investment) => {
            const project = data.projects.find((item) => item.id === Number(investment.projectId));
            if (!project) return null;
            return (
              <div className="col-lg-6" key={investment.id}>
                <div className="card h-100 border-0">
                  <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <h5 className="mb-1">{project.name}</h5>
                      <span className="badge badge-sf-gold">{investment.amount} CELO</span>
                    </div>
                    <p className="small text-muted">{project.description}</p>
                    <div className="mb-3"><ProgressBar value={projectProgress(project)} label="Milestones completed" /></div>
                    <div className="mb-3"><ProgressBar value={fundingPercent(project)} label="Funding goal" /></div>
                    <a className="small fw-semibold" href={project.githubLink} target="_blank" rel="noreferrer">
                      View repository →
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No investments yet"
          text="Browse open proposals and fund a scholar to see your portfolio here."
          actionLabel="Fund scholars"
          actionTo="/fundscholar"
        />
      )}
    </>
  );
}
