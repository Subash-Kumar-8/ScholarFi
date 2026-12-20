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
dropdown. Bytecode sizes after compilation: registry 1448, pitch 11654, signup 5694, funding 11124 bytes;
`IPitch` is 0 bytes.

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

- `ScholarFiRegistry.register()` is idempotent, so profile updates work.
- `ScholarFiPitch` uses 1-based project IDs, matching the backend's auto-increment IDs and the funding
  contract.
- `ScholarFiFunding` holds CELO until the project owner (reported by the pitch contract) withdraws. If
  the pitch lookup fails, the deployer is the fallback. Plain transfers are rejected.
- `ScholarFiSignup` stores emails publicly on-chain and is not used by the production flow; deploy it
  only if you need parity with the old frontend. Do not use it with real personal data.
- Verify and publish each contract on Blockscout after deployment so the ABI and source are public.
- Get a security review before using any of these with real funds.
