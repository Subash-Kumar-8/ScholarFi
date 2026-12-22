import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { CHAIN_ID, CHAIN_PARAMS, DEMO_ENABLED, getConfigIssues } from "./config";
import * as demoData from "./demoData";
import * as chainData from "./services/chainData";
import { sameAddress } from "./utils";

const Web3Context = createContext(null);
const EMPTY_SNAPSHOT = { projects: [], users: [], investments: [], messages: [], requests: [] };

const saved = (key) => {
  try {
    return window.localStorage.getItem(key) || "";
  } catch (error) {
    return "";
  }
};

const persist = (key, value) => {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch (error) {
    /* storage is optional */
  }
};

const friendlyError = (error) => {
  const code = error?.code;
  const message = String(error?.message || error || "");
  if (code === 4001 || /user denied|user rejected/i.test(message)) {
    return "You rejected the request in MetaMask. Nothing was saved.";
  }
  if (code === -32002) {
    return "MetaMask already has a pending request. Check the extension and try again.";
  }
  return message || "The request could not be completed.";
};

export function Web3Provider({ children }) {
  const [mode, setMode] = useState(DEMO_ENABLED ? "demo" : "chain");
  const [account, setAccount] = useState(() => saved("scholarfi.account"));
  const [chainId, setChainId] = useState(null);
  const [role, setRole] = useState(() => saved("scholarfi.role"));
  const [profile, setProfile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [snapshot, setSnapshot] = useState(() => (DEMO_ENABLED ? demoData.getState() : EMPTY_SNAPSHOT));

  const isDemo = mode === "demo";
  const currentAccount = account || (isDemo ? demoData.DEMO_ACCOUNT : "");

  const notify = useCallback((message, variant = "success") => {
    setToast({ message, variant, id: Date.now() });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const next = isDemo ? demoData.getState() : await chainData.getSnapshot(account);
      setSnapshot(next);
    } catch (caught) {
      setSnapshot(EMPTY_SNAPSHOT);
      const message = caught?.message || "ScholarFi data could not be loaded.";
      setError(message);
      notify(message, "danger");
    }
  }, [account, isDemo, notify]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const user = account ? snapshot.users.find((item) => sameAddress(item.address, account)) || null : null;
    setProfile(user);
  }, [account, snapshot.users]);

  useEffect(() => {
    if (!window.ethereum) return undefined;
    const onAccounts = (accounts) => {
      if (accounts && accounts.length) {
        setAccount(accounts[0]);
        setMode("chain");
      } else {
        setAccount("");
        setProfile(null);
      }
    };
    const onChain = (hexChainId) => setChainId(parseInt(hexChainId, 16));
    window.ethereum.on?.("accountsChanged", onAccounts);
    window.ethereum.on?.("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAccounts);
      window.ethereum.removeListener?.("chainChanged", onChain);
    };
  }, []);

  const connect = useCallback(
    async (preferredRole = "scholar") => {
      setBusy(true);
      setError("");
      try {
        if (!window.ethereum) {
          if (!DEMO_ENABLED) {
            throw new Error("Install MetaMask to use ScholarFi in production mode.");
          }
          setMode("demo");
          setAccount(demoData.DEMO_ACCOUNT);
          setChainId(CHAIN_ID);
          setRole(preferredRole);
          persist("scholarfi.account", demoData.DEMO_ACCOUNT);
          persist("scholarfi.role", preferredRole);
          notify("Demo mode enabled — data is stored in this browser.", "info");
          return { ok: true, account: demoData.DEMO_ACCOUNT, mode: "demo" };
        }

        const provider = new ethers.providers.Web3Provider(window.ethereum);
        const accounts = await provider.send("eth_requestAccounts", []);
        let network = await provider.getNetwork();

        if (network.chainId !== CHAIN_ID) {
          try {
            await window.ethereum.request({
              method: "wallet_switchEthereumChain",
              params: [{ chainId: CHAIN_PARAMS.chainId }],
            });
            network = await provider.getNetwork();
          } catch (switchError) {
            if (switchError.code === 4902) {
              await window.ethereum.request({
                method: "wallet_addEthereumChain",
                params: [CHAIN_PARAMS],
              });
              network = await provider.getNetwork();
            } else {
              throw switchError;
            }
          }
        }

        const active = accounts[0];
        setAccount(active);
        setChainId(network.chainId);
        setMode("chain");
        setRole(preferredRole);
        persist("scholarfi.account", active);
        persist("scholarfi.role", preferredRole);
        notify(
          network.chainId === CHAIN_ID
            ? "Wallet connected successfully."
            : "Wallet connected. Please switch to the configured network.",
          network.chainId === CHAIN_ID ? "success" : "warning"
        );
        return { ok: true, account: active, mode: "chain" };
      } catch (caught) {
        const message = caught?.message || "Wallet connection failed.";
        setError(message);
        notify(message, "danger");
        return { ok: false, error: message };
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const signup = useCallback(
    async ({ name, email, role: nextRole, terms }) => {
      if (!terms) throw new Error("Please accept the terms and conditions.");
      setBusy(true);
      setError("");
      try {
        let active = account;
        let activeIsDemo = isDemo;
        if (!active) {
          const result = await connect(nextRole);
          if (!result.ok) throw new Error(result.error);
          active = result.account;
          activeIsDemo = result.mode === "demo";
        }

        const user = activeIsDemo
          ? demoData.registerUser({ address: active, name, email, role: nextRole })
          : await chainData.registerUser({ address: active, name, email, role: nextRole });

        setAccount(active);
        setRole(nextRole);
        setProfile(user);
        persist("scholarfi.account", active);
        persist("scholarfi.role", nextRole);
        await refresh();
        notify("Your ScholarFi profile is ready.");
        return user;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [account, connect, isDemo, notify, refresh]
  );

  const pitchProject = useCallback(
    async (project) => {
      setBusy(true);
      setError("");
      try {
        const payload = { ...project, owner: currentAccount, actor: currentAccount };
        const savedProject = isDemo ? demoData.addProject(payload) : await chainData.addProject(payload);
        await refresh();
        notify("Project pitched successfully.");
        return savedProject;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const fundProject = useCallback(
    async ({ projectId, amount }) => {
      setBusy(true);
      setError("");
      try {
        const payload = { projectId, investor: currentAccount, amount };
        const investment = isDemo ? demoData.invest(payload) : await chainData.invest(payload);
        await refresh();
        notify(
          isDemo
            ? `Demo pledge of ${amount} CELO recorded in this browser.`
            : `Funded ${amount} CELO. Thank you for supporting research.`
        );
        return investment;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const addMilestone = useCallback(
    async ({ projectId, title }) => {
      setBusy(true);
      setError("");
      try {
        const payload = { projectId, title, actor: currentAccount };
        const project = isDemo ? demoData.addMilestone(payload) : await chainData.addMilestone(payload);
        await refresh();
        notify("Milestone added.");
        return project;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const toggleMilestone = useCallback(
    async ({ projectId, milestoneId }) => {
      setBusy(true);
      setError("");
      try {
        const payload = { projectId, milestoneId, actor: currentAccount };
        const project = isDemo ? demoData.toggleMilestone(payload) : await chainData.toggleMilestone(payload);
        await refresh();
        notify("Milestone status updated.");
        return project;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const sendMessage = useCallback(
    async ({ to, text }) => {
      setBusy(true);
      setError("");
      try {
        const payload = { from: currentAccount, to, text };
        const message = isDemo ? demoData.sendMessage(payload) : await chainData.sendMessage(payload);
        await refresh();
        notify("Message sent.");
        return message;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const requestFunding = useCallback(
    async (to) => {
      setBusy(true);
      setError("");
      try {
        const payload = { from: currentAccount, to };
        const request = isDemo ? demoData.requestFunding(payload) : await chainData.requestFunding(payload);
        await refresh();
        notify(isDemo ? "Funding request saved in demo mode." : "Funding request sent.");
        return request;
      } catch (caught) {
        const message = friendlyError(caught);
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [currentAccount, isDemo, notify, refresh]
  );

  const disconnect = useCallback(() => {
    setAccount("");
    setRole("");
    setProfile(null);
    setMode(DEMO_ENABLED ? "demo" : "chain");
    persist("scholarfi.account", "");
    persist("scholarfi.role", "");
    notify("Signed out of ScholarFi.", "info");
  }, [notify]);

  const value = useMemo(
    () => ({
      mode,
      isDemo,
      demoEnabled: DEMO_ENABLED,
      configIssues: getConfigIssues(),
      account,
      currentAccount,
      chainId,
      role,
      profile,
      busy,
      error,
      toast,
      data: snapshot,
      isConnected: Boolean(account),
      notify,
      clearToast,
      connect,
      refresh,
      signup,
      pitchProject,
      fundProject,
      addMilestone,
      toggleMilestone,
      sendMessage,
      requestFunding,
      disconnect,
    }),
    [
      mode, isDemo, account, currentAccount, chainId, role, profile, busy, error, toast,
      snapshot, notify, clearToast, connect, refresh, signup, pitchProject, fundProject,
      addMilestone, toggleMilestone, sendMessage, requestFunding, disconnect,
    ]
  );

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export const useWeb3 = () => {
  const context = useContext(Web3Context);
  if (!context) throw new Error("useWeb3 must be used inside Web3Provider");
  return context;
};
