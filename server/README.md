# ScholarFi API

Backend for the ScholarFi frontend. It stores wallet profiles and project metadata off-chain, while the
frontend submits the corresponding Celo transaction first. It never stores private keys, passwords or
on-chain PII.

Built with **Node 20+**, **Express 4**, **SQLite** (`better-sqlite3`) and **ethers v5** — the same signing
library the frontend uses.

## Run locally

```bash
cd server
npm install
cp .env.example .env
npm start
```

The API listens on `http://localhost:4000`. Check `GET /health`.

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
| `GET` | `/users` | no | Wallet profiles |
| `GET` | `/investments` | no | Investments; optional `?investor=` and `?projectId=` |
| `GET` | `/messages` | no | Messages; optional `?address=` filter |
| `GET` | `/requests` | no | Funding requests; optional `?address=` filter |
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
Issued at: 2026-01-01T00:00:00.000Z
```

The frontend base64-encodes it because HTTP header values cannot contain newlines. Plain text statements
are also accepted for non-browser clients.

The server:

1. Decodes and parses the statement.
2. Checks the address matches the signed statement.
3. Rejects statements older than `SIGNATURE_MAX_AGE_MS` (default 5 minutes) or too far in the future.
4. Recovers the signer with `ethers.utils.verifyMessage` and compares it to `X-Wallet-Address`.
5. Records the signature hash so the same signature cannot be replayed.
6. Binds the verified wallet to the request for authorization checks.

Errors use a consistent shape:

```json
{ "error": { "code": "UNAUTHORIZED", "message": "..." } }
```

## Idempotency and consistency

- `POST /projects` and `POST /investments` deduplicate by `txHash`. Retrying after a network failure
  returns the original record instead of duplicating it.
- `POST /investments` updates `projects.funded` in the same SQLite transaction as the insert.
- Milestone changes are restricted to the project owner.

## Configuration

See [.env.example](./.env.example). Important variables:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `HOST` | `0.0.0.0` | |
| `NODE_ENV` | `development` | |
| `CORS_ORIGIN` | `*` | Set to your frontend origin(s) in production; comma-separated list supported |
| `DB_PATH` | `./data/scholarfi.sqlite` | Use a persistent volume |
| `SIGNATURE_MAX_AGE_MS` | `300000` | Signature validity window |
| `RATE_LIMIT_WRITES` / `RATE_LIMIT_WINDOW_MS` | `120` / `900000` | Per-IP POST limit |
| `TRUST_PROXY` | `false` | Enable only behind a trusted reverse proxy |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` |

## Tests

```bash
npm test
```

11 integration tests cover authentication, replay and expiry protection, ownership rules, idempotency,
funding totals and route mounting. No external services are required.

## Deployment

### Docker

```bash
cd server
docker build -t scholarfi-api .
docker run -p 4000:4000 \
  -e NODE_ENV=production \
  -e CORS_ORIGIN=https://scholarfi.example.com \
  -v scholarfi-data:/app/data \
  scholarfi-api
```

### Platform notes

- Terminate HTTPS at the platform or a reverse proxy and set `TRUST_PROXY=true` there.
- Keep `DB_PATH` on a persistent volume. SQLite is appropriate for a single API instance; for multiple
  replicas, replace `src/store.js` with a Postgres-backed implementation behind the same interface.
- Set `CORS_ORIGIN` to the exact frontend domain, not `*`.
- Monitor `GET /health` and the JSON logs on stdout.
- The API does not verify on-chain transaction finality. The frontend submits the transaction and sends
  the resulting hash; add an indexer or receipt-checking step before handling real funds.

## Security notes

- Never put private keys or passwords in this service.
- Keep the signature window short and the rate limit enabled.
- Validate all input before writing; zod schemas are defined in `src/validation.js`.
- Add request-body logging only in a privacy-safe form — profile bodies contain emails.
