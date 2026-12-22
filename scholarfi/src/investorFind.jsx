import React, { useState } from "react";
import { useWeb3 } from "./Web3Context";
import { sameAddress } from "./utils";
import { AppNav, Avatar, EmptyState, PageHeader, StatCard } from "./UI";
import "./Styles/investerFind.css";

export default function InvestorFind() {
  const { currentAccount, profile, data, requestFunding, notify } = useWeb3();
  const [version, setVersion] = useState(0);
  const investors = data.users.filter(
    (user) => user.role === "investor" && !sameAddress(user.address, currentAccount)
  );
  const requests = data.requests.filter((item) => sameAddress(item.from, currentAccount));

  const handleRequest = async (to) => {
    try {
      await requestFunding(to);
      setVersion((value) => value + 1);
    } catch (error) {
      notify(error.message, "danger");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Scholar workspace"
        title="Find investors"
        subtitle={`Reach out to supporters for ${profile?.name || "your"} research.`}
      />
      <AppNav role="scholar" active="investors" />
      <div className="row g-3 mb-4">
        <div className="col-md-6"><StatCard label="Investors available" value={investors.length} icon="◉" /></div>
        <div className="col-md-6"><StatCard label="Requests sent" value={requests.length} icon="↗" /></div>
      </div>

      <div className="row g-4" key={version}>
        <div className="col-lg-7">
          <div className="card border-0 h-100">
            <div className="card-header">Investor directory</div>
            <div className="card-body p-3">
              {investors.length ? (
                <div className="list-group list-group-flush">
                  {investors.map((investor) => (
                    <div className="list-group-item d-flex align-items-center gap-3" key={investor.address}>
                      <Avatar name={investor.name} />
                      <div className="flex-grow-1">
                        <div className="fw-semibold">{investor.name}</div>
                        <div className="small text-muted">Request funding through ScholarFi</div>
                      </div>
                      <button className="btn btn-outline-primary btn-sm" onClick={() => handleRequest(investor.address)}>
                        Request funding
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No investors yet" text="Investors will appear here once they join." />
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card border-0 h-100">
            <div className="card-header">Requests sent</div>
            <div className="card-body p-4">
              {requests.length ? (
                <ul className="list-unstyled mb-0">
                  {requests.map((request) => {
                    const investor = data.users.find(
                      (user) => user.role === "investor" && sameAddress(user.address, request.to)
                    );
                    return (
                      <li className="d-flex justify-content-between border-bottom py-2 small" key={request.id}>
                        <span>{investor?.name || request.to}</span>
                        <span className="badge badge-sf-teal">Sent</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState title="No requests yet" text="Request funding from an investor to start a conversation." />
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
