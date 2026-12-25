# TutupBuku Pay — Private Creator Payroll on BNB Chain

**Payroll where the public chain never sees amounts or recipients — and the
creator can still open a signed receipt when paperwork demands it.**

Built for the **BNB Privacy Hackathon, AnomaPay track** ("Onchain Privacy Made
Easy"). The flow mirrors AnomaPay: **mint → shielded transfer → burn** via Pay
Addresses.

> **Honest status up front:** this repository is a **local simulation
> prototype**. It does **not** call the official `@anomaorg/anoma-app-sdk`
> yet and moves **no real funds**. The app logic is written against an
> SDK-shaped adapter so going live means swapping the adapter backend, not
> rewriting the app. The full simulation-vs-live boundary is spelled out in
> [Simulation vs. live SDK](#simulation-vs-live-sdk-the-honest-boundary).

## The problem

Indonesian creators and freelancers get paid by studios, brands and platforms.
On a public chain, every payment exposes **who paid whom and how much** —
rates, client lists and income become public to competitors and strangers.
But going fully dark breaks real life too: freelancers need income proof for
**taxes, visas and loans**.

TutupBuku Pay splits the difference: **shielded by default, disclosable by
choice** — one signed receipt at a time, never the whole history.

## How it works

```mermaid
sequenceDiagram
    participant E as Employer (EVM wallet)
    participant P as Shielded pool (AnomaPay)
    participant C as Creator (Pay Address)
    participant A as Accountant / tax office
    E->>P: 1 · Mint — shield deposit (public: commitment hash only)
    E->>P: 2 · Shielded transfer — pay invoice (public: nullifier hash only)
    Note over P: change returns to employer, still shielded
    C->>P: 3 · Burn — unshield to creator EVM address
    C-->>A: Selective disclosure — signed receipt (amount + period) for one invoice
```

1. **Mint** — the employer shields a deposit (e.g. 500 USDT). Publicly, only
   a commitment hash appears.
2. **Shielded transfer** — the invoice amount (e.g. 320 USDT) moves to the
   creator's Pay Address; change (180 USDT) returns to the employer. Publicly,
   only a nullifier hash appears — unlinkable to amount or recipient.
3. **Burn** — the creator unshields to their public EVM address when they
   choose.
4. **Selective disclosure** — the creator generates a signed receipt
   (invoice id, amount, token, period) for an accountant. Its hash — and only
   the hash — can be anchored on-chain via `ReceiptAnchor.sol`, so the
   receipt's existence and timestamp are provable without revealing contents.

## Features

- **Shielded payroll flow** — mint / transfer / burn with commitments,
  nullifiers and a double-spend guard (`src/pool.js`).
- **Leak-check** — the demo continuously scans the serialized public ledger
  and proves no amount, name, pay address or period is present.
- **Selective-disclosure receipts** — HMAC-signed, tamper-evident; changing
  the amount or period breaks verification (try the demo's tamper button).
- **Hash-only receipt anchor** — `contracts/ReceiptAnchor.sol` anchors receipt
  hashes on BSC testnet (97). No amount, recipient or invoice data ever goes
  on-chain.
- **Zero-dependency demo** — one static `index.html`, deployable anywhere;
  `index.html?demo=run` auto-runs the full flow (handy for screenshots/video).

## Quick start

Requirements: Node.js ≥ 18 (tests only). The demo needs no build step.

```bash
# Run the test suite (18 assertions: flow, double-spend, leak-check, receipts)
npm test

# Serve the demo locally, then open http://localhost:4173
npm run demo
# …or simply open index.html in a browser.
# Auto-run variant: http://localhost:4173/?demo=run
```

In the demo: edit the invoice, then click **1 · Mint → 2 · Pay creator →
3 · Burn** (or **Run full flow**). Watch the right-hand panel: the public
ledger only ever gains hashes, and the leak-check stays green. Then generate
a disclosure receipt, verify it, and try tampering with it.

![TutupBuku Pay demo after a full mint → shielded transfer → burn run: private balances on the left, hash-only public ledger and 4/4 leak-check PASS on the right, verified disclosure receipt below.](docs/demo.png)

## Architecture

| Path | Role |
| --- | --- |
| `src/pool.js` | SDK-shaped shielded-pool adapter: `ShieldedPool` (mint/transfer/burn, balances, public view) + `disclosureReceipt` / `verifyReceipt`. This is the seam where the live Anoma SDK plugs in. |
| `test/pool.test.js` | Node test suite: full payroll flow, double-spend & overspend rejection, structural leak-check, receipt tamper cases. |
| `index.html` | Self-contained demo website (browser mirror of the pool logic, WebCrypto SHA-256/HMAC). No external requests. |
| `contracts/ReceiptAnchor.sol` | Minimal hash-only anchor contract (Solidity ^0.8.20), deployable to BSC testnet (97) with faucet funds. Not yet deployed. |

**Privacy model (what each party sees):**

| Data | Public chain | Employer | Creator | Accountant (with receipt) |
| --- | :---: | :---: | :---: | :---: |
| Commitment / nullifier hashes | ✅ | ✅ | ✅ | — |
| Invoice amount | ❌ | ✅ | ✅ | ✅ (disclosed) |
| Recipient identity / Pay Address | ❌ | ✅ | ✅ | ❌ |
| Payroll period | ❌ | ✅ | ✅ | ✅ (disclosed) |
| Creator's other income/history | ❌ | ❌ | ✅ | ❌ |

## Simulation vs. live SDK (the honest boundary)

| Aspect | This prototype | Live AnomaPay |
| --- | --- | --- |
| Pool backend | Local simulation: SHA-256 commitments/nullifiers in memory | `@anomaorg/anoma-app-sdk` shielded pool with real ZK proofs |
| Network | None (browser/Node only) | BSC mainnet (56) — the SDK chain list has **no BSC testnet** (Base / Ethereum / Sepolia / BSC mainnet) |
| Funds | Simulated USDT amounts, nothing moves | Real tokens, real gas |
| Credentials | None needed | Heliax backend/indexer credentials required |
| Receipt signing | HMAC with a locally generated secret (stand-in for the creator's key) | Creator key / viewing-key based disclosure |
| Receipt anchor | Contract written, **not deployed** | Deploy to BSC testnet (97) with faucet funds, or mainnet |
| App logic & UX | **Real** — invoice flow, leak-check, disclosure UX | Unchanged; only the adapter backend swaps |

What the simulation does prove: the product flow, the information boundary
(public = hashes only, enforced by tests), double-spend/overspend handling,
and the disclosure-receipt UX. What it does **not** prove: cryptographic
privacy against a real adversary — that comes from the Anoma pool's ZK
machinery once the SDK backend is connected.

### Path to live

1. Obtain Heliax backend/indexer credentials for `@anomaorg/anoma-app-sdk`.
2. Replace the `ShieldedPool` internals in `src/pool.js` with SDK calls
   (mint/transfer/burn on BSC, chain 56); keep the public interface.
3. Replace the HMAC receipt secret with creator-key signing / viewing keys.
4. Deploy `ReceiptAnchor.sol` (BSC testnet 97 first) and wire the demo's
   anchor hash to it.
5. Re-run the leak-check against the real public data the SDK exposes.

## Hackathon submission

BNB Privacy Hackathon (AnomaPay track), deadline **16 Jan 2027, 06:59 WIB**
(15 Jan 2027, 23:59 UTC). Required submission pieces: codebase (this repo),
app website (the static demo), X post, and pitch video.

## License

[MIT](LICENSE)
