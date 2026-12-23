# 🎓 ScholarFi

ScholarFi connects scholars with investors through transparent, milestone-based research funding. Scholars pitch ideas, supporters fund them with CELO, and progress is visible to everyone.

Built with **React 18 + Create React App**, **Bootstrap 5**, **React Router 6**, and **ethers v5**.

---

## Quick start

The runnable app is in `scholarfi/` (the repo root is a legacy scaffold).

```bash
cd scholarfi
npm install
npm start
```

Development and test environments use demo mode by default. To force demo mode in a preview build:

```bash
REACT_APP_ENABLE_DEMO=true npm run build
```

The production backend lives in [`server/`](./server) — an Express + PostgreSQL API with wallet-signature
authorization. Run it locally with:

```bash
cd server
docker compose up --build
```

This repo is also linked to Neon. `neon init` writes the database variables to the repo-root
`.env.local`, which the API loads automatically on startup.

Production builds disable demo data unless `REACT_APP_ENABLE_DEMO=true` is explicitly set.

### Profile onboarding

Joining connects a wallet and sets the preferred role, then always opens the profile form. The profile is
only created after submitting a name, email and terms acceptance:

- **Scholar:** `/scholarJoin` → `/scholarSignup` → `/scholarDashboard`
- **Investor:** `/investorJoin` → `/investorSignup` → `/investordashboard`

In demo mode the demo wallet starts without a profile, so the form must be completed before the dashboard
shows a name. In production the form submits a wallet-signed request plus the on-chain registration
transaction hash; the API stores the profile off-chain and verifies the receipt.

---

## Production setup

Create `scholarfi/.env.local` (or set the variables in your hosting platform):

```env
REACT_APP_ENABLE_DEMO=false
REACT_APP_NETWORK=sepolia
REACT_APP_API_BASE_URL=https://api.example.com
```

The deployed Celo Sepolia addresses and compiled ABIs are bundled in
`scholarfi/src/Contract/deployment/` (copied from [`blockchain/`](./blockchain)), so no contract env vars
are required. Override a variable below only when using a different deployment. Signup is optional —
production profiles are stored by the API.

Optional overrides:

| Variable | Purpose |
|---|---|
| `REACT_APP_REGISTRY_CONTRACT` | Override the bundled registry address |
| `REACT_APP_PITCH_CONTRACT` | Override the bundled pitch address |
| `REACT_APP_FUNDING_CONTRACT` | Override the bundled funding address |
| `REACT_APP_SIGNUP_CONTRACT` | Override the bundled signup address |
| `REACT_APP_CHAIN_ID` | Optional cross-check of `REACT_APP_NETWORK` (`11142220` for sepolia, `42220` for mainnet); conflicting values show a configuration error |
| `REACT_APP_RPC_URL` | Custom RPC endpoint |
| `REACT_APP_EXPLORER_URL` | Custom block explorer |
| `REACT_APP_REGISTRY_ABI` | JSON ABI override for the registry contract |
| `REACT_APP_PITCH_ABI` | JSON ABI override for the pitch contract |
| `REACT_APP_FUNDING_ABI` | JSON ABI override for the funding contract |

If required production variables are missing, the app shows a **Configuration required** screen instead of silently displaying mock data.

### Backend production settings

Set these on the API host (see the configuration table in [`server/README.md`](./server/README.md#configuration)):

```env
NODE_ENV=production
CORS_ORIGIN=https://scholarfi.example.com
DATABASE_URL=postgres://user:password@postgres-host:5432/scholarfi?sslmode=require
DATABASE_SSL=true
CHAIN_ID=11142220
RPC_URL=https://forno.celo-sepolia.celo-testnet.org
REQUIRE_SCOPED_SIGNATURE=true
REQUIRE_CHAIN_PROOF=true
```

`CORS_ORIGIN` is mandatory in production. `REQUIRE_SCOPED_SIGNATURE` binds each wallet signature to one
method, path and body; `REQUIRE_CHAIN_PROOF` verifies the transaction receipt, contract, chain, sender
and on-chain state (including `isUserRegistered` for profiles, since `register()` is idempotent and only
emits `UserRegistered` on the first registration) before storing a profile, pitch or pledge.

### Backend API

The production frontend expects a backend at `REACT_APP_API_BASE_URL` with these endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/projects` | Indexed projects with goals, categories and milestones |
| `GET` | `/users` | Profiles keyed by wallet address |
| `GET` | `/investments` | Investment records |
| `GET` | `/messages` | Investor ↔ scholar messages |
| `GET` | `/requests` | Funding requests |
| `POST` | `/users` | Create/update a wallet profile |
| `POST` | `/projects` | Store project metadata after the on-chain pitch |
| `POST` | `/investments` | Store an investment after the on-chain pledge |
| `POST` | `/projects/:id/milestones` | Add a milestone |
| `POST` | `/projects/:id/milestones/:milestoneId/toggle` | Toggle a milestone |
| `POST` | `/messages` | Send a message |
| `POST` | `/requests` | Send a funding request |

Write requests include signed wallet headers:

```text
X-Wallet-Address: 0x...
X-Wallet-Signature: 0x...
X-Wallet-Statement: <base64 of the statement below>
```

```text
ScholarFi request
Address: 0x...
Method: POST
Path: /projects
Body: 0x<keccak256 of the canonically sorted JSON body>
Issued at: 2026-01-01T00:00:00.000Z
```

The backend recovers the signer, checks expiry and replay protection, verifies the statement scope, then
verifies the on-chain receipt for profile, pitch and pledge writes. Names and emails are sent to the
backend, never written to a public chain.

---

## Data flow

- **Demo mode** (`REACT_APP_ENABLE_DEMO=true` or non-production default): `src/demoData.js` seeds and stores data in `localStorage`.
- **Production mode**: `src/services/chainData.js` reads indexed data from the API; writes first submit the relevant Celo transaction, then persist metadata through the signed API request.
- `src/Web3Context.jsx` owns the wallet, the data snapshot, refresh behavior and all actions. Pages read the snapshot from context instead of importing mock data.

Helper functions live in `src/utils.js`; Bootstrap theme tokens live in `src/Styles/theme.css`.

---

## Features

| Feature | Status |
|---|---|
| Wallet-first sign-in (no passwords) | ✅ |
| Scholar and investor profiles | ✅ |
| Pitch research projects with goals, categories and milestones | ✅ |
| Fund projects with CELO pledges | ✅ |
| Milestone tracking and progress bars | ✅ |
| Investor directory, funding requests and messaging | ✅ |
| Responsive Bootstrap UI with a consistent theme | ✅ |
| Production mode with config validation and signed API writes | ✅ |
| Backend API with scoped signatures, receipt verification and PostgreSQL | ✅ in `server/` |
| Deployed Celo Sepolia contracts and bundled ABIs | ✅ |

---

## Commands

From `scholarfi/`:

```bash
npm test        # component and data-layer tests
npm run build   # production build into scholarfi/build
```

The test suite runs in demo mode, so no backend is needed.

---

## Deployment

`npm run build` outputs `scholarfi/build/`. Deploy that folder to any static host. Because routing uses `BrowserRouter`, configure an SPA fallback so paths such as `/scholarDashboard` serve `index.html`.
Netlify uses the included `scholarfi/public/_redirects`; on other hosts add an equivalent rewrite or a
custom `404.html` fallback. Terminate HTTPS and keep `REACT_APP_API_BASE_URL` on the same scheme.

---

## Security notes

- Never store passwords, emails or private keys on-chain.
- Demo-mode data is public only to the local browser; clear `scholarfi.data.v1` in browser storage to reset it.
- Production writes require action-scoped wallet signatures and verified on-chain receipts.
- Restrict backend CORS to the exact frontend origin and keep the RPC endpoint available.
- Testnet CELO has no monetary value. Use a reviewed contract deployment and add confirmation-depth
  checks before handling real funds.

## License

MIT — see [LICENSE](./LICENSE).
