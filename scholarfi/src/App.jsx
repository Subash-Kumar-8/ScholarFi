import React from "react";
import { BrowserRouter as Router, Navigate, Route, Routes, Link } from "react-router-dom";
import AppShell from "./AppShell.jsx";
import { Web3Provider } from "./Web3Context.jsx";
import ScholarFi from "./landing.jsx";
import TandC from "./Terms.jsx";
import ConnectWallet from "./CreateWallet.jsx";
import CreateWallet from "./InvestorWallet.jsx";
import InvestorSignUp from "./investorSignup.jsx";
import ScholarSignUp from "./scholarSignup.jsx";
import Scholardashboard from "./scholarDasboard.jsx";
import InvestorDashboard from "./investerDasboard.jsx";
import Projects from "./scholarProjects.jsx";
import PitchProjectForm from "./pitchInput.jsx";
import InvestorFind from "./investorFind.jsx";
import ScholarMetamask from "./scholarMetamask.jsx";
import InvestorMetamask from "./investorMetamask.jsx";
import InvesterProjects from "./inveterprojects.jsx";
import ScholarFund from "./scholarfund.jsx";
import SetupRequired from "./SetupRequired.jsx";
import { DEMO_ENABLED, getConfigIssues } from "./config.js";

function NotFound() {
  return (
    <div className="text-center py-5">
      <div className="sf-stat-label mb-2">404</div>
      <h1 className="sf-page-title">Page not found</h1>
      <p className="sf-subtitle">The page you are looking for has moved or never existed.</p>
      <Link className="btn btn-primary mt-3" to="/">Back to home</Link>
    </div>
  );
}

function App() {
  const configIssues = getConfigIssues();
  if (!DEMO_ENABLED && configIssues.length) {
    return <SetupRequired issues={configIssues} />;
  }

  return (
    <Web3Provider>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<ScholarFi />} />
            <Route path="/scholarJoin" element={<ConnectWallet />} />
            <Route path="/investorJoin" element={<CreateWallet />} />
            <Route path="/scholarSignup" element={<ScholarSignUp />} />
            <Route path="/investorSignup" element={<InvestorSignUp />} />
            <Route path="/scholarDashboard" element={<Scholardashboard />} />
            <Route path="/investordashboard" element={<InvestorDashboard />} />
            <Route path="/scholarproject" element={<Projects />} />
            <Route path="/pitchproject" element={<PitchProjectForm />} />
            <Route path="/findinvestor" element={<InvestorFind />} />
            <Route path="/investedprojects" element={<InvesterProjects />} />
            <Route path="/fundscholar" element={<ScholarFund />} />
            <Route path="/scholarmetamask" element={<ScholarMetamask />} />
            <Route path="/investormetamask" element={<InvestorMetamask />} />
            <Route path="/terms" element={<TandC />} />
            <Route path="/T&C" element={<TandC />} />
            <Route path="/fund" element={<Navigate to="/fundscholar" replace />} />
            <Route path="/projects" element={<Navigate to="/scholarproject" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Router>
    </Web3Provider>
  );
}

export default App;
