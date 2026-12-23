# ScholarFi contracts

Four single-file Solidity contracts, all compiled with **solc 0.8.26** and deployable directly in Remix:

| File | Purpose | Constructor |
|---|---|---|
| `ScholarFiRegistry.sol` | `register()`, `isUserRegistered(address)` | none |
| `ScholarFiPitch.sol` | `pitchProject(...)`, `getAllProjects()`, `getProject(id)`, `projectCount()` | none |
| `ScholarFiSignup.sol` | Legacy `createAccount(name,email,terms)` profile store | none |
| `ScholarFiFunding.sol` | CELO pledges: `fundProject(id)`, `getProjectFunding(id)` | pitch address |

Matching `.abi.json` files are included for each contract.

**Alfajores (chain 44787) is retired.** Deploy these on **Celo Sepolia**:

- Chain ID: `11142220`
- RPC: `https://forno.celo-sepolia.celo-testnet.org`
- Explorer: `https://celo-sepolia.blockscout.com`
- Faucet: `https://faucet.celo.org/celo-sepolia`

## Deploy in Remix

1. Open <https://remix.ethereum.org> with MetaMask set to Celo Sepolia.
2. Create each `.sol` file in the File Explorer and paste its contents.
3. Solidity Compiler → version `0.8.26` → compile each file.
4. Deploy & Run Transactions → Environment: **Injected Provider – MetaMask**.
5. Deploy in this order:
   1. `ScholarFiRegistry` — no constructor argument
   2. `ScholarFiPitch` — no constructor argument; copy its address
   3. `ScholarFiSignup` — optional; no constructor argument
   4. `ScholarFiFunding` — constructor argument: the `ScholarFiPitch` address from step 2
6. Confirm each transaction and record the four deployed addresses.

Remix also lists `IPitch` from `ScholarFiFunding.sol`. It is an interface, so it has no bytecode and
shows "This contract may be abstract…" — ignore it. Always select `ScholarFiFunding` in the contract
dropdown. Bytecode sizes after compiling with solc 0.8.26: registry 724, pitch 5827, signup 2847,
funding 5441 bytes; `IPitch` is 0 bytes.

## Configure the frontend

The addresses in `../addresses/` and ABIs in `../abis/` are copied into
`scholarfi/src/Contract/deployment/` and used by the app automatically. Create `scholarfi/.env.local`
with only the non-contract settings:

```env
REACT_APP_ENABLE_DEMO=false
REACT_APP_NETWORK=sepolia
REACT_APP_API_BASE_URL=http://localhost:4000
```

Then rebuild:

```bash
cd scholarfi
npm run build
```

Override `REACT_APP_REGISTRY_CONTRACT`, `REACT_APP_PITCH_CONTRACT`, `REACT_APP_FUNDING_CONTRACT`, or
`REACT_APP_SIGNUP_CONTRACT` only when redeploying. ABI overrides are also optional because the compiled
ABIs are bundled. After changing files in `../addresses/` or `../abis/`, copy them again into
`scholarfi/src/Contract/deployment/` before rebuilding.

## Notes

- `ScholarFiRegistry.register()` is idempotent: `UserRegistered` is emitted only on the first
  registration. The backend verifies `isUserRegistered(wallet)`, so profile updates work without a new
  event.
- `ScholarFiPitch` uses 1-based project IDs, matching the backend's auto-increment IDs and the funding
  contract.
- `ScholarFiFunding` requires a non-zero pitch address in its constructor and holds CELO until the
  owner reported by that pitch contract withdraws. There is no deployer emergency withdrawal and no
  pitch-lookup fallback: if the pitch contract cannot be queried or the project does not exist,
  withdrawals revert. `totalFunding` is the remaining withdrawable balance; `contributions` /
  `getContribution` record lifetime pledges per funder and never decrease on withdrawal. Plain
  transfers are rejected.
- `ScholarFiSignup` stores names and emails publicly on-chain and is not used by the production flow;
  deploy it only if you need parity with the old frontend. Never use real personal data with it.
- Verify and publish each contract on Blockscout after deployment so the ABI and source are public.
- Get a security review before using any of these with real funds.

## Redeploying `ScholarFiFunding.sol`

Editing this source file does **not** change an already-deployed contract. The currently deployed
funding contract on Celo Sepolia still contains `ownerWithdraw()` and the deployer fallback, so a new
deployment is required to apply the security fixes:

1. In Remix on **Celo Sepolia (chain ID `11142220`)**, compile `ScholarFiFunding.sol` with solc
   `0.8.26` and deploy with the existing `ScholarFiPitch` address
   `0x767C7bBBA4AB2aC2f01E53c3Fb9A9bdb7861aA71` as the constructor argument.
2. Verify the new contract on <https://celo-sepolia.blockscout.com> and confirm `pitch()` returns the
   pitch address above.
3. Only after the new address is verified, update the funding address in
   `blockchain/addresses/ScholarFiFunding.js`, `scholarfi/src/Contract/deployment/addresses/ScholarFiFunding.js`,
   the `FUNDING_CONTRACT` / `REACT_APP_FUNDING_CONTRACT` environment settings (if overridden), and
   rebuild/redeploy the frontend.
4. Any CELO already pledged to the old funding contract remains in the old contract; it cannot be
   migrated automatically. Move pledges manually with the approval of the project owners before
   switching addresses.
