# ScholarFi API

Backend for the ScholarFi frontend. It stores wallet profiles and project metadata off-chain, while the
frontend submits the corresponding Celo transaction first. It never stores private keys, passwords or
on-chain PII.

Built with **Node 20+**, **Express 4**, **PostgreSQL** (`pg`) and **ethers v5** — the same signing
library the frontend uses.

## Run locally

The easiest option starts PostgreSQL and the API together:

```bash
cd server
docker compose up --build
```

The API listens on `http://localhost:4000` and PostgreSQL on `localhost:5432`. Check `GET /health`.

To run the API against your own PostgreSQL instance:

```bash
cd server
npm install
# create a gitignored .env with DATABASE_URL (see the configuration table below)
npm start
```

The schema in `migrations/001_init.sql` is applied automatically on startup.

### Neon

This repo is linked to a Neon project via `neon init`. The CLI writes `DATABASE_URL` and related
variables to the repo-root `.env.local`; the API loads that file on startup (explicit process env
still takes precedence). TLS settings from the Neon connection string are honored, and the schema is
applied automatically.

Point the frontend at it:

```env
# scholarfi/.env.local
REACT_APP_ENABLE_DEMO=false
REACT_APP_API_BASE_URL=http://localhost:4000
REACT_APP_NETWORK=sepolia
```

The Celo Sepolia contract addresses and ABIs are already bundled in
`scholarfi/src/Contract/deployment/`, so contract variables are only needed when using a different
deployment. In development, `REACT_APP_API_BASE_URL` defaults to `http://localhost:4000`.

## Endpoints

Routes are mounted at both `/` and `/api`, so `API_BASE_URL` may include an `/api` suffix.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | no | Service status |
| `GET` | `/projects` | no | Projects with milestones; optional `?owner=0x...` |
| `GET` | `/users` | no | Public profiles (email omitted) |
| `GET` | `/users/me` | signed | Connected wallet's own profile (includes email) |
| `GET` | `/investments` | no | Investments; optional `?investor=` and `?projectId=` |
| `GET` | `/messages` | signed | Messages for the connected wallet (`?address=` must match) |
| `GET` | `/requests` | signed | Funding requests for the connected wallet (`?address=` must match) |
| `POST` | `/users` | signed | Create or update a profile |
| `POST` | `/projects` | signed | Store project metadata after the on-chain pitch |
| `POST` | `/investments` | signed | Record a pledge after the on-chain funding tx |
| `POST` | `/projects/:id/milestones` | signed | Add a milestone (project owner only) |
| `POST` | `/projects/:id/milestones/:milestoneId/toggle` | signed | Toggle a milestone (project owner only) |
| `POST` | `/messages` | signed | Send a message |
| `POST` | `/requests` | signed | Send a funding request |

### Request bodies

```jsonc
// POST /users
{ "address": "0x...", "name": "Ada", "email": "ada@example.com", "role": "scholar" }

// POST /projects
{ "owner": "0x...", "name": "Title", "description": "Abstract",
  "githubLink": "https://github.com/...", "category": "Health",
  "goal": 5, "txHash": "0x..." }

// POST /investments
{ "projectId": 1, "investor": "0x...", "amount": 2.5, "txHash": "0x..." }

// POST /projects/1/milestones
{ "title": "Pilot study" }

// POST /messages
{ "to": "0x...", "text": "Hello" }

// POST /requests
{ "to": "0x..." }
```

`from`/`owner`/`investor` always come from the verified signature, never from the body alone. A body
address that differs from the signer returns `403`.

## Wallet authentication

Every signed write sends three headers:

```text
X-Wallet-Address: 0x...
X-Wallet-Signature: 0x...
X-Wallet-Statement: <base64>
```

The decoded statement is:

```text
ScholarFi request
Address: 0x...
Method: POST
Path: /projects
Body: 0x<keccak256 of canonically sorted JSON body>
Issued at: 2026-01-01T00:00:00.000Z
```

The frontend base64-encodes it because HTTP header values cannot contain newlines. Plain text statements
are also accepted for non-browser clients. `Method`, `Path` and `Body` are optional in development but
**required in production**; they bind the signature to one endpoint and one payload.

The server:

1. Decodes and parses the statement.
2. Checks the address matches the signed statement.
3. Rejects statements older than `SIGNATURE_MAX_AGE_MS` (default 5 minutes) or too far in the future.
4. Recovers the signer with `ethers.utils.verifyMessage` and compares it to `X-Wallet-Address`.
5. Verifies the statement scope against the actual method, path and body hash.
6. For writes, records a canonical signature hash after validation/proof so the same signature cannot be replayed (including re-encoded variants). Signed reads are verified but not burned.
7. Binds the verified wallet to the request for authorization checks.

Errors use a consistent shape:

```json
{ "error": { "code": "UNAUTHORIZED", "message": "..." } }
```

## Idempotency and consistency

- `POST /users`, `POST /projects` and `POST /investments` require a `txHash` and, in production, verify
  the on-chain receipt before writing anything. The API checks the network, contract address, sender,
  success status and the emitted event arguments.
- Verified pitch events supply the 1-based on-chain project id, so API ids stay aligned with the pitch
  and funding contracts even after a database reset.
- `POST /projects` and `POST /investments` deduplicate by `txHash`. Retrying after a network failure
  returns the original record instead of duplicating it.
- `POST /investments` updates `projects.funded` in the same PostgreSQL transaction as the insert.
- Milestone changes are restricted to the project owner.

## Configuration

Configure a gitignored `server/.env`. Important variables:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `HOST` | `0.0.0.0` | |
| `NODE_ENV` | `development` | Production requires `CORS_ORIGIN` |
| `CORS_ORIGIN` | `http://localhost:3000` in dev | Required in production; comma-separated list supported |
| `DATABASE_URL` | local `postgres://postgres:postgres@localhost:5432/scholarfi` | Required in production; must include `sslmode=require` or `sslmode=verify-full` |
| `DATABASE_SSL` | `false` | Set true to force TLS locally; production always uses verified TLS |
| `DB_POOL_MAX` | `10` | Maximum PostgreSQL connections per API instance |
| `SIGNATURE_MAX_AGE_MS` | `300000` | Signature validity window |
| `RATE_LIMIT_WRITES` / `RATE_LIMIT_WINDOW_MS` | `120` / `900000` | Per-IP POST limit, shared through PostgreSQL |
| `TRUST_PROXY` | `false` | Enable only behind a trusted reverse proxy |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` |
| `CHAIN_ID` | `11142220` | Celo Sepolia; set `42220` for mainnet |
| `RPC_URL` | Celo Sepolia Forno | Must match `CHAIN_ID` |
| `REGISTRY_CONTRACT` / `PITCH_CONTRACT` / `FUNDING_CONTRACT` | Bundled Sepolia addresses | Set when redeploying |
| `REQUIRE_SCOPED_SIGNATURE` | `true` in production | Set false only with `ALLOW_INSECURE_DEV=true` in controlled staging |
| `REQUIRE_CHAIN_PROOF` | `true` in production | Set false only with `ALLOW_INSECURE_DEV=true` in controlled staging |
| `MIN_CONFIRMATIONS` | `3` in production, `0` in dev | Blocks accepted before a receipt is this deep |
| `ALLOW_INSECURE_DEV` | `false` | Escape hatch for controlled staging only; never use for real funds |

## Tests

```bash
npm test
```

22 tests cover authentication, scoped signatures, replay and expiry protection, receipt verification
with a mocked provider, ownership rules, idempotency, funding totals and route mounting. They use an
in-memory PostgreSQL-compatible database (`pg-mem`), so no external service is required.

## Deployment

### Docker

```bash
cd server
docker build -t scholarfi-api .
docker run -p 4000:4000 \
  -e CORS_ORIGIN=https://scholarfi.example.com \
  -e DATABASE_URL=postgres://user:password@postgres-host:5432/scholarfi \
  -e DATABASE_SSL=true \
  -e RPC_URL=https://forno.celo-sepolia.celo-testnet.org \
  scholarfi-api
```

### Platform notes

- Terminate HTTPS at the platform or a reverse proxy and set `TRUST_PROXY=true` there.
- Use a managed PostgreSQL instance or a persistent volume for `postgres-data`; the API applies its
  migration on startup and supports multiple replicas through the connection pool.
- Keep `DATABASE_URL` secret. It is redacted from startup logs.
- Set `CORS_ORIGIN` to the exact frontend domain, not `*`.
- Monitor `GET /health` and the JSON logs on stdout.
- Keep `RPC_URL` healthy: production writes are rejected if a receipt cannot be verified. The RPC account
  is public data only; never put a private key in this service.
- For high-value mainnet use, add confirmation-depth checks and a security review in addition to receipt
  verification.

## Security notes

- Never put private keys or passwords in this service.
- Keep the signature window short and the rate limit enabled.
- Validate all input before writing; zod schemas are defined in `src/validation.js`.
- Add request-body logging only in a privacy-safe form — profile bodies contain emails.
