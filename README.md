# QuantSecurity

A Robinhood Chain address only shows a hash of its public key until the account signs a transaction; after that anyone can
read the full key. That is normal and harmless with today's computers, but a large quantum computer could in theory turn a
visible key into the private key, and nobody knows when or whether that will happen. QuantSecurity measures how much ETH
and how many official stock tokens on Robinhood Chain sit at addresses whose key is already visible. It is built to
record a daily Merkle snapshot of every covered account in the `QsecIndex` contract (live, no snapshot published yet: daily
snapshots start once the team publisher runs), lets anyone check an address in the browser, and lets anyone prove an
exposure in a contract that recovers the key from a raw signed transaction inside the EVM.

How much of Robinhood Chain sits behind a public key anyone can already see? QuantSecurity counts it, address by address, and anyone can prove an exposure on chain.

## Read this before anything else

This repository is the working code behind https://usequantsecurity.xyz.

- **What runs today.** The site, the address check (live reads of nonce, code, EIP-7702 delegation, ETH and 10 stock token
  balances, Chainlink prices) and the one-click proof check: it takes a real transaction from the newest Robinhood Chain
  blocks, recovers the sender's public key in the browser and asks the `QsecExposureProof` code the same question through
  `eth_call`. The publisher that builds snapshots runs end to end against Robinhood Chain (a dry run on 10 Dec 2026 read
  2,816 candidate accounts at one block).
- **What is deployed, and what is still empty.** `QsecExposureProof` and `QsecIndex` are deployed on Robinhood Chain
  (11 Dec 2026, block 135,623,344) and their source is verified on Blockscout. No snapshot has been published and no proof
  has been recorded yet: the team publisher is not configured, so the index pages say so instead of showing numbers. The
  one-click check asks the deployed `QsecExposureProof` through `eth_call`; nothing is stored unless someone submits a
  proof from their own wallet.
- **What you have to trust.** While every snapshot comes from the team's publisher, the numbers depend on the team: the
  publisher decides which accounts are found and what each leaf says. On chain, only a "no key seen" leaf contradicted by a
  proof recorded at or before the snapshot block can be challenged. A wrong balance or a missed account can only be found by
  rebuilding the snapshot from the leaf file or an archive node. Anyone can run the open source publisher (`publisher/`)
  with their own key and a little ETH for gas and post a second stream to `QsecIndex`; the site lists it apart from the
  team's.
- **What reads live data.** The official Robinhood Chain RPC (through the site's own relay) for every read; nothing else.
- **What is planned and not built.** Proofs from transactions on Ethereum and Arbitrum, address notifications, an index of
  third-party tokens and a paid API. They are listed on `/roadmap` as planned.
- **What nothing here claims.** That any account is protected or will be lost on any date, that a key is private when it
  is "not seen" here (it may be visible on another chain or in a signed message), or any value for $QSEQ.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/index`, `/address/[a]`, `/prove`, `/snapshots/[id]`, `/evidence`, `/docs`, `/roadmap`, `/token`) and API routes (`/api/rpc`, `/api/index`, `/api/health`, `/api/proof`, `/api/address/[a]`, `/api/latest-tx`, `/api/tx/[hash]`, `/api/snapshot/[id]/leaf`). |
| `src/components/` | Interface components (`qs/` for the index, address check, proof console; `wallet/` for the wallet dialog). |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed addresses, team publisher), `assets.ts` (the 10 stock tokens and their Chainlink feeds). |
| `src/lib/` | Transaction decoding and key recovery (`txcodec.ts`), the Merkle tree (`merkle.ts`), the RPC relay rules, server reads and the logic the tests cover. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`, with real Robinhood Chain transaction fixtures). |
| `publisher/` | The daily snapshot publisher, the rebuild check and the proof preparation tool. |
| `scripts/` | `verify-deployment`, the contract artifact builder, the on-chain address check, a local deploy script and the end-to-end helper. |
| `public/` | Icons, wallet logos and `snapshots/` (published leaf files, named by their keccak256). |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test --no-match-contract QsecForkTest
```

The fork tests replay real Robinhood Chain transactions against a fork:

```
QSEC_FORK_URL=<robinhood chain rpc> forge test --fork-url <robinhood chain rpc> --match-contract QsecForkTest --evm-version cancun
```

### What was checked for this snapshot

Checked on 10 and 11 December 2026 with Node 25.8.2 and forge 1.5.1:

- `npm run typecheck` and `npm run lint`: clean.
- `npm test`: 51 passed, 0 failed on 12 December 2026 (transaction decoding and key recovery vectors, Merkle tree, publisher snapshot, RPC relay and its size limits, snapshot-dependent wording, USD values).
- `forge test`: 31 passed, 0 failed without a fork (QsecExposureProof 19, QsecIndex 8, invariants 3, QsecCodeProbe 1).
  The 4 fork tests passed against Robinhood Chain on 10 December 2026, replaying real legacy, EIP-1559 and EIP-7702 transactions.
- `npm run build`: 27 routes.
- An end-to-end run on a local fork (chain id 4663, anvil + Playwright, kept with the internal notes): 8 of 8 browser checks passed; `verify-deployment` passed on that
  deployment and failed when the two addresses were swapped. Gas measured there: QsecExposureProof deployment 1,362,489,
  QsecIndex deployment 1,067,333, one submitProof 216,400, one publishSnapshot with 11 assets 278,268.
- Publisher dry run on Robinhood Chain at block 134,852,179: 2,816 candidates, 2,436 accounts in the tree, leaf file 496 KB.
  Nothing was published (dry run, before the contracts were deployed).
- `npm run verify-deployment` against the Robinhood Chain deployment on 11 December 2026: 7 checks OK, 0 failed (the
  `Exposed` event check was skipped because no proof has been recorded yet). Both contracts verified on Blockscout.

Not run: a snapshot or a recorded proof on Robinhood Chain, the Blockscout holder lists (no key), WalletConnect (no project id).

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4960. With no configuration everything that exists works: the index pages say what is missing (no publisher, no snapshot yet),
the address check and the proof check read Robinhood Chain through the built-in relay. `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`
(32 hex characters) turns on WalletConnect in the wallet dialog; without it the dialog says "Not configured on this site yet".

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| `QsecExposureProof` | `0xc0cab95842100b2459b3ab652b7572796403b149` | [Blockscout](https://robinhoodchain.blockscout.com/address/0xc0cab95842100b2459b3ab652b7572796403b149?tab=contract) |
| `QsecIndex` | `0x28ec110298a3268709a4fca0b726c0084884ae06` | [Blockscout](https://robinhoodchain.blockscout.com/address/0x28ec110298a3268709a4fca0b726c0084884ae06?tab=contract) |

Robinhood Chain (chain id 4663), deployed on 11 December 2026 at block 135,623,344. `QsecIndex` was created with the
`QsecExposureProof` address as its constructor argument.

`QsecExposureProof.submitProof(rawTx, pubKey)` decodes a legacy, EIP-2930, EIP-1559 or EIP-7702 transaction, rebuilds the
digest the sender signed, recovers the signer, checks that the 64-byte key is on secp256k1 and hashes to the signer, refuses
high-s signatures, and records the key once per address with the Robinhood Chain block (read from ArbSys). A second valid
transaction for an address is an extra proof event; a transaction can be used once. `checkProof` answers the same question
as a view. `QsecIndex.publishSnapshot` records, per publisher, a Merkle root of every covered account, the keccak256 of the
published leaf file and the totals per asset and class; `challenge` records a leaf that says "no key seen" for an account
proven at or before the snapshot block. Both functions are live; as long as no snapshot has been published there is no
leaf to recompute against a root and nothing to challenge, and the site says so instead of labelling these parts as running.
Neither contract has an owner, admin, pause, upgrade, fee or balance.

## Verify a deployment

```
npm run verify-deployment -- --proof <address> --index <address> --proof-tx <hash> --index-tx <hash> [--rpc <url>]
```

Without flags the addresses come from `src/config/contracts.ts`. The script checks that the code at each address equals
the build in this repository, that `QsecIndex.EXPOSURE()` points at `QsecExposureProof`, that the creation transactions
carry the compiled creation code, and that the newest `Exposed` event's block matches its transaction. It prints OK or
FAIL per check and exits 1 on any FAIL.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- **Robinhood Chain RPC** for everything: balances, nonces, code, Chainlink answers, contract events and transactions.
  The server caches the index view for 30 seconds and the newest transactions for 8 seconds; when the RPC rate-limits,
  pages say "The chain's RPC is busy" instead of showing old or estimated numbers.
- **Raw transactions** are rebuilt from the RPC's fields (it has no raw-transaction method) and used only when they hash
  to the transaction hash.
- **Coverage.** Accounts are found from the Transfer logs of the 10 covered stock tokens, from proof records and, when a
  `BLOCKSCOUT_API_KEY` is set on the publisher machine, from holder lists. ETH-only holders that never touched a covered
  token are not found, so ETH coverage is reported as not measurable.
- **Rebuilding a snapshot** needs an archive node or the published leaf file; the root on chain tells you whether the file
  was changed (`npm run publisher:rebuild -- <id>`).
- **Not seen:** keys exposed on other chains, in signed messages (for example permits) or anywhere off chain.

## Token

$QSEQ is the QuantSecurity token on Robinhood Chain (on-chain name "Quant Security", symbol QSEQ, 18 decimals). Contract
address: `0x8db40d96596643b8666ac90b1ca97f24d0478172`
([explorer](https://robinhoodchain.blockscout.com/token/0x8db40d96596643b8666ac90b1ca97f24d0478172)); usequantsecurity.xyz shows the same address.
It has no promised value. Token features (CSV export of the historical index, a paid address watch list) are a Concept;
the index, address checks, proofs and challenges are free and never need the token.

## Deploy your own

1. Import the repository into a Next.js host (preset Next.js, root `./`). All variables are optional:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | server reads | https URL of a Robinhood Chain RPC |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | browser fallback RPC | https URL |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | shared rate limits and a mirror of leaf files | REST URL and token of a Redis-compatible store |

2. Contracts: from `contracts/` (settings in `foundry.toml`), deploy `QsecExposureProof`, then `QsecIndex` with the
   `QsecExposureProof` address as its only constructor argument, for example with `forge create`. Put both
   addresses, the deploy block and the two transaction hashes into `src/config/contracts.ts` and run `npm run verify-deployment`.
3. Publisher: on a machine you control (never the web host), create a key file holding `0x` + 64 hex characters with mode
   600, fund it with a little ETH, put its address in `TEAM_PUBLISHER_ADDRESS` in `src/config/contracts.ts`, and run once a day
   `QSEC_PUBLISHER_KEY_PATH=<path> npm run publisher`. Each run writes `public/snapshots/<hash>.json`; publish that file
   with the site. Other optional publisher variables are listed at the top of `publisher/run.ts`.
4. Check: `/` returns 200 and `/api/health` returns JSON on your domain.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The contracts, the publisher, the API routes and the relay rules are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The DM Sans and JetBrains Mono fonts are
self-hosted under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their
projects and are used only to identify each wallet. The QuantSecurity name, logo and artwork belong to the project and are not licensed for reuse as a brand.
