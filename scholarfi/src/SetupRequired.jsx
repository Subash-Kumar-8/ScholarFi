import React from "react";

export default function SetupRequired({ issues = [] }) {
  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <div className="card border-0">
            <div className="card-body p-4 p-lg-5">
              <span className="badge badge-sf-gold mb-3">Configuration required</span>
              <h1 className="sf-page-title">ScholarFi is not configured for production yet</h1>
              <p className="sf-subtitle">
                Demo data is disabled in production builds. Add the backend URL and deployed contract addresses before
                deploying, or explicitly enable demo mode for a preview environment.
              </p>
              <div className="alert alert-warning mt-4">
                <strong>Missing configuration:</strong>
                <ul className="mb-0 mt-2">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
              <p className="small text-muted mb-0">
                See <code>.env.example</code> and the README for the full list of variables and API endpoints.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
