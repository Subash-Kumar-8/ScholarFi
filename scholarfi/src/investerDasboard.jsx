import React, { useState } from "react";
import { useWeb3 } from "./Web3Context";
import { projectProgress, sameAddress } from "./utils";
import { AppNav, Avatar, EmptyState, Modal, PageHeader, ProfileCard, ProgressBar, StatCard } from "./UI";
import "./Styles/investerDasboard.css";

export default function InvestorDashboard() {
  const { account, currentAccount, profile, data, sendMessage, notify } = useWeb3();
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);

  const scholars = data.users.filter(
    (user) => user.role === "scholar" && !sameAddress(user.address, currentAccount)
  );
  const projects = data.projects;
  const messages = data.messages.filter(
    (item) => sameAddress(item.from, currentAccount) && sameAddress(item.to, selected)
  );
  const selectedProjects = selected ? projects.filter((project) => sameAddress(project.owner, selected)) : [];
  const selectedScholar = scholars.find((scholar) => sameAddress(scholar.address, selected)) || null;

  const openChat = (scholar) => {
    setSelected(scholar.address);
    setMessage("");
  };

  const handleSend = async (event) => {
    event.preventDefault();
    if (!message.trim() || !selected) return;
    try {
      await sendMessage({ to: selected, text: message.trim() });
      setMessage("");
      setVersion((value) => value + 1);
    } catch (error) {
      notify(error.message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Investor workspace"
        title={`Welcome back, ${profile?.name || "Investor"}`}
        subtitle="Discover scholars, follow their milestones and get in touch."
      />
      <AppNav role="investor" active="dashboard" />
      <div className="row g-3 mb-4">
        <div className="col-md-4"><StatCard label="Scholars to explore" value={scholars.length} icon="◉" /></div>
        <div className="col-md-4"><StatCard label="Open projects" value={projects.length} icon="✎" /></div>
        <div className="col-md-4"><StatCard label="Total pledged" value={`${projects.reduce((sum, p) => sum + p.funded, 0).toFixed(1)} CELO`} icon="◈" /></div>
      </div>

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="card border-0 h-100">
            <div className="card-header">List of scholars</div>
            <div className="card-body p-3">
              {scholars.length ? (
                <div className="list-group list-group-flush">
                  {scholars.map((scholar) => (
                    <div className="list-group-item d-flex align-items-center gap-3" key={scholar.address}>
                      <Avatar name={scholar.name} />
                      <div className="flex-grow-1">
                        <div className="fw-semibold">{scholar.name}</div>
                        <div className="small text-muted">Message through ScholarFi</div>
                      </div>
                      <button className="btn btn-outline-primary btn-sm" onClick={() => openChat(scholar)}>
                        Message
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No scholars yet" text="New scholars will appear here once they register." />
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-7 d-flex flex-column gap-4">
          <ProfileCard profile={profile} role="investor" account={account} />
          <div className="card border-0 h-100">
            <div className="card-header">
              {selectedScholar ? `${selectedScholar.name}'s progress` : "Select a scholar"}
            </div>
            <div className="card-body p-4">
              {selectedProjects.length ? (
                selectedProjects.map((project) => (
                  <div className="mb-4" key={project.id}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <h6 className="mb-0">{project.name}</h6>
                      <span className="small text-muted">{project.category}</span>
                    </div>
                    <ProgressBar value={projectProgress(project)} label="Milestones completed" />
                  </div>
                ))
              ) : (
                <p className="sf-subtitle mb-4">Pick a scholar from the list to see their progress.</p>
              )}

            </div>
          </div>
        </div>
      </div>

      {selectedScholar && (
        <Modal
          title={`Message ${selectedScholar.name}`}
          onClose={() => setSelected(null)}
          size=""
          footer={
            <button className="btn btn-primary" type="submit" form="scholar-chat-form">
              Send message
            </button>
          }
        >
          <p className="small text-muted mb-3">
            Chat with {selectedScholar.name} about their research and funding needs.
          </p>
          <div className="border rounded p-3 mb-3 bg-light" style={{ maxHeight: 200, overflowY: "auto" }}>
            {messages.length ? (
              messages.slice(0, 10).map((item) => (
                <div className="small mb-2" key={`${item.id}-${version}`}>
                  <strong>You:</strong> {item.text}
                </div>
              ))
            ) : (
              <div className="small text-muted mb-0">No messages yet. Start the conversation below.</div>
            )}
          </div>
          <form id="scholar-chat-form" onSubmit={handleSend}>
            <label className="form-label fw-semibold" htmlFor="scholar-message">Your message</label>
            <input
              id="scholar-message"
              className="form-control"
              type="text"
              placeholder="Write a message…"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              required
            />
          </form>
        </Modal>
      )}
    </>
  );
}
