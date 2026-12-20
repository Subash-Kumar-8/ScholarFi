import React from "react";
import { useWeb3 } from "./Web3Context";
import { AppNav, PageHeader, StatusBadge } from "./UI";

export default function WalletDetails({ role = "scholar" }) {
  const { account, chainId, mode, profile, connect, disconnect, busy } = useWeb3();

  const copyAddress = async () => {
    if (!account || !navigator.clipboard) return;
    await navigator.clipboard.writeText(account);
  };

  return (
    <>
      <PageHeader
        eyebrow={`${role === "scholar" ? "Scholar" : "Investor"} settings`}
        title="Wallet details"
        subtitle="Review the wallet connected to your ScholarFi account."
      />
      <AppNav role={role} active="wallet" />
      <div className="row g-4">
        <div className="col-lg-7">
          <div className="card border-0 h-100">
            <div className="card-header d-flex justify-content-between align-items-center">
              <span>Connected wallet</span>
              <StatusBadge mode={mode} />
            </div>
            <div className="card-body p-4">
              {account ? (
                <div className="list-group list-group-flush">
                  <div className="list-group-item px-0">
                    <div className="sf-stat-label">Account</div>
                    <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                      <code className="small">{account}</code>
                      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={copyAddress}>
                        Copy
                      </button>
                    </div>
                  </div>
                  <div className="list-group-item px-0">
                    <div className="sf-stat-label">Network chain ID</div>
                    <div className="mt-1">{chainId ?? "11142220 (Celo Sepolia)"}</div>
                  </div>
                  <div className="list-group-item px-0">
                    <div className="sf-stat-label">Profile</div>
                    <div className="mt-1">{profile?.name || "No profile yet"}</div>
                  </div>
                </div>
              ) : (
                <p className="sf-subtitle mb-0">No wallet is connected. Connect one to use ScholarFi.</p>
              )}
              <div className="d-flex flex-wrap gap-2 mt-4">
                <button className="btn btn-primary btn-sm" type="button" onClick={() => connect(role)} disabled={busy}>
                  {busy ? "Connecting…" : account ? "Refresh connection" : "Connect wallet"}
                </button>
                {account && (
                  <button className="btn btn-outline-secondary btn-sm" type="button" onClick={disconnect}>
                    Sign out
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card border-0 h-100">
            <div className="card-header">About wallet sign-in</div>
            <div className="card-body p-4">
              <p className="small text-muted">
                Your wallet address is your identity on ScholarFi. We never store private keys or passwords. Signing a
                transaction is the only time MetaMask asks for confirmation.
              </p>
              <p className="small text-muted mb-0">
                In demo mode, profiles, projects and funding are stored only in this browser. Deploy contracts and set the
                <code> REACT_APP_*_CONTRACT </code> variables to switch to on-chain mode.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
