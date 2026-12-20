import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWeb3 } from "./Web3Context";
import { AppNav, PageHeader } from "./UI";
import "./Styles/pitchInput.css";

const CATEGORIES = ["Blockchain", "Creative Tech", "Health", "Education", "Climate", "Other"];

export default function PitchProjectForm() {
  const navigate = useNavigate();
  const { pitchProject, busy, account, notify } = useWeb3();
  const [form, setForm] = useState({ name: "", description: "", github: "", category: CATEGORIES[0], goal: "1" });

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      await pitchProject({
        name: form.name.trim(),
        description: form.description.trim(),
        githubLink: form.github.trim(),
        category: form.category,
        goal: Number(form.goal),
      });
      navigate("/scholarproject");
    } catch (error) {
      notify(error.message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Scholar workspace"
        title="Pitch your project"
        subtitle="Describe your research, set a funding goal and share your repository."
      />
      <AppNav role="scholar" active="projects" />
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <div className="card border-0">
            <div className="card-body p-4 p-lg-5">
              {!account && (
                <div className="alert alert-info small">
                  You are in demo mode. Your proposal will be saved in this browser. Connect a wallet to publish on-chain.
                </div>
              )}
              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="pitch-name">Project name</label>
                  <input
                    id="pitch-name"
                    className="form-control"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Open Climate Data"
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="pitch-description">Description</label>
                  <textarea
                    id="pitch-description"
                    className="form-control"
                    name="description"
                    rows="5"
                    value={form.description}
                    onChange={handleChange}
                    placeholder="What is your research question and how will funding help?"
                    required
                  />
                </div>
                <div className="row g-3 mb-4">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold" htmlFor="pitch-github">Repository URL</label>
                    <input
                      id="pitch-github"
                      className="form-control"
                      name="github"
                      type="url"
                      value={form.github}
                      onChange={handleChange}
                      placeholder="https://github.com/…"
                      required
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" htmlFor="pitch-category">Category</label>
                    <select
                      id="pitch-category"
                      className="form-select"
                      name="category"
                      value={form.category}
                      onChange={handleChange}
                    >
                      {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" htmlFor="pitch-goal">Goal (CELO)</label>
                    <input
                      id="pitch-goal"
                      className="form-control"
                      name="goal"
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={form.goal}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <button className="btn btn-sf-gold" type="submit" disabled={busy}>
                    {busy ? "Submitting…" : "Submit proposal"}
                  </button>
                  <button className="btn btn-outline-secondary" type="button" onClick={() => navigate("/scholarproject")}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
