# Handshake

**Conditional payments on Ethereum.**

Handshake replaces handshake agreements with smart contracts. Instead of trusting someone to pay you after you finish the job, you use an escrow contract that releases funds automatically when a verifiable condition is met.

"Edit my podcast episode and publish it by Friday" becomes a smart contract that checks your RSS feed and pays you the moment the episode goes live. No invoicing. No "net 30." No chasing payments.

## Why This Exists

The crypto industry has built sophisticated infrastructure for trading, lending, and yield farming. But the most common economic interaction on earth -- **"I'll pay you when you do the thing"** -- has zero credible onchain infrastructure.

Legal contracts handle this today, but they are expensive, slow to enforce, and inaccessible to most freelancer/contractor relationships. Worse, they assume human parties with legal standing.

AI agents can't sign legal contracts. They can't sue. They have no legal personhood. A conditional smart contract with oracle verification is the **only** enforceable agreement available to an AI agent hiring a human or another agent. As agents increasingly perform economic work, this infrastructure becomes essential.

## How It Works

```
1. Two parties agree on terms: "Pay 500 USDC when podcast is published"
2. Payer deposits 500 USDC into an escrow smart contract
3. An oracle (running in a secure enclave) monitors the condition
4. When the podcast appears in the RSS feed, the oracle verifies it
5. The smart contract automatically releases 500 USDC to the payee
```

If the deadline passes without the condition being met, the payer can reclaim their funds. Either party can also trigger a mutual release or refund at any time if they both agree.

No middleman. No platform fee. No admin keys. No one can freeze or redirect the funds.

## What's in This Repo

```
handshake/
  src/                    # Solidity smart contracts
    Agreement.sol         # The escrow contract (~140 lines)
    AgreementFactory.sol  # Deploys new agreements
  test/                   # Contract tests (14 tests, all passing)
  oracle/                 # Python oracle service
  cli/                    # Command-line tool for creating/managing agreements
  x402/                   # HTTP 402 payment demo (agent pays for API access)
    server/               # FastAPI server with paywalled endpoint
    client/               # Agent script that pays autonomously
    demo.sh               # One-command demo of the full flow
  frontend/               # React web interface
  script/                 # Foundry deployment scripts
```

## Quick Start

### Prerequisites

You need these installed on your machine:

- **Git**: Version control. [Install guide](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git)
- **Foundry**: Ethereum development toolkit. Install by running:
  ```bash
  curl -L https://foundry.paradigm.xyz | bash
  foundryup
  ```
- **Python 3.10+**: For the oracle, CLI, and x402 demo. [Download](https://www.python.org/downloads/)
- **Node.js 18+**: For the frontend. [Download](https://nodejs.org/)

### 1. Clone the repo

```bash
git clone https://github.com/0xapriori/handshake-escrow.git
cd handshake-escrow
```

### 2. Build the smart contracts

```bash
forge build
```

This compiles the Solidity contracts and generates the ABI files that the other components need.

### 3. Run the tests

```bash
forge test -v
```

You should see 14 tests pass, covering the full lifecycle: funding, oracle attestation, timeout refund, mutual release, mutual refund, access control, and edge cases.

### 4. Install Python dependencies

```bash
pip install web3 requests python-dotenv click fastapi uvicorn
```

### 5. Run the x402 demo (easiest way to see it work)

This demo runs everything locally -- no testnet needed, no wallet needed, no ETH needed.

```bash
./x402/demo.sh
```

What happens:
1. A local Ethereum node (Anvil) starts
2. An API server starts with a paywalled endpoint
3. An "agent" script requests the endpoint, receives a 402 Payment Required response
4. The agent reads the payment terms, sends 0.01 ETH on-chain
5. The agent retries with proof of payment, receives the resource
6. The entire flow completes in under a second with zero human intervention

## Using the CLI

The CLI lets you create and manage agreements from the command line.

### Set up environment variables

```bash
export RPC_URL="https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY"
export PRIVATE_KEY="0xYOUR_PRIVATE_KEY"
```

### Create an agreement

```bash
python3 cli/handshake.py create \
  --factory 0x1f0319C9ae0AD59AC9427F381221266a9aa9EB6c \
  --payee 0xRECIPIENT_ADDRESS \
  --oracle 0xORACLE_ADDRESS \
  --amount 10000000000000000 \
  --condition-url https://example.com/deliverable \
  --deadline-hours 168
```

This deploys a new Agreement contract. The `--amount` is in wei (10000000000000000 = 0.01 ETH). The `--condition-url` is the URL the oracle will check -- when it returns HTTP 200, the condition is met.

### Fund the agreement

```bash
python3 cli/handshake.py fund \
  --agreement 0xAGREEMENT_ADDRESS \
  --amount 10000000000000000
```

### Check status

```bash
python3 cli/handshake.py status --agreement 0xAGREEMENT_ADDRESS
```

### Claim timeout (if deadline passed)

```bash
python3 cli/handshake.py claim-timeout --agreement 0xAGREEMENT_ADDRESS
```

### Approve mutual release (both parties must call this)

```bash
python3 cli/handshake.py approve-release --agreement 0xAGREEMENT_ADDRESS
```

## Using the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser and connect MetaMask. Make sure MetaMask is set to Sepolia testnet.

The frontend lets you:
- **Create**: Set payee, oracle, token, amount, condition URL, and deadline. After deployment, the app shows the contract address and a shareable link.
- **My Agreements**: See all agreements where you're the payer or payee. Sorted by status (active first). Click any agreement to view details.
- **Look Up**: Paste any agreement address to view its full state, fund it, approve release/refund, or claim timeout. Shareable via URL (`?agreement=0x...`).

## Running the Oracle

The oracle monitors funded agreements and submits attestations when conditions are met.

```bash
export RPC_URL="https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY"
export ORACLE_PRIVATE_KEY="0xYOUR_ORACLE_KEY"
export WATCH_AGREEMENTS='[{
  "address": "0xAGREEMENT_ADDRESS",
  "condition": {
    "type": "URL_RETURNS_200",
    "params": {"url": "https://example.com/deliverable"}
  }
}]'

python3 oracle/oracle.py
```

The oracle polls every 30 seconds (configurable via `POLL_INTERVAL`). When it detects that the URL returns HTTP 200, it submits an attestation transaction that releases the escrowed funds to the payee.

## Deployed Contracts

| Network | Contract | Address |
|---------|----------|---------|
| Sepolia | AgreementFactory | [`0x1f0319C9ae0AD59AC9427F381221266a9aa9EB6c`](https://sepolia.etherscan.io/address/0x1f0319C9ae0AD59AC9427F381221266a9aa9EB6c) |

## Design Principles

Handshake is built to align with the Ethereum Foundation's [CROPS Mandate](https://ethereum.org):

- **Censorship Resistance**: No admin keys. No allowlists. No one can freeze or redirect escrowed funds. Post-FOCIL, agreement transactions reach the chain through 17 independent actors per slot.
- **Open Source**: Everything is MIT licensed and forkable. No proprietary dependencies.
- **Privacy**: Agreement terms are hashed on-chain -- the full human-readable terms stay between the parties. Only the escrow state, token, and amount are visible.
- **Security**: The core escrow contract is ~140 lines of Solidity. No proxy patterns, no upgradeability, no governance tokens. Contracts are immutable once deployed.

### The Walkaway Test

If every developer, every oracle operator, and every frontend host disappeared tomorrow:

- Existing agreements keep working (contracts are on-chain and immutable)
- Funds in escrow are recoverable (timeout returns to payer, mutual release always works)
- Anyone can run a new oracle node (the code is open source)
- Anyone can host a new frontend (it's a static site)
- The protocol requires zero ongoing maintenance

## Condition Types

The prototype supports one condition type. More are planned:

| Condition | Status | How It Works |
|-----------|--------|-------------|
| `URL_RETURNS_200` | Live | Oracle checks if a URL returns HTTP 200 |
| `GITHUB_PR_MERGED` | Planned | Oracle checks GitHub API for merged PR |
| `IPFS_HASH_EXISTS` | Planned | Oracle checks if a file exists on IPFS |
| `ONCHAIN_EVENT` | Planned | Contract reads chain state directly (no oracle needed) |
| `MULTI_SIG_APPROVAL` | Planned | Both parties sign to confirm delivery |

## Architecture

```
                    ┌──────────────────┐
                    │   Frontend / CLI  │  Users define agreement terms
                    └────────┬─────────┘
                             │
                             v
                    ┌──────────────────┐
                    │ AgreementFactory  │  Deploys escrow contracts
                    └────────┬─────────┘
                             │
                             v
                    ┌──────────────────┐
                    │    Agreement      │  Holds funds, enforces rules
                    │    (Escrow)       │  No admin keys, immutable
                    └────────┬─────────┘
                             ^
                             │ attestation
                    ┌────────┴─────────┐
                    │  Oracle Service   │  Checks conditions,
                    │  (TEE Enclave)    │  submits proof on-chain
                    └──────────────────┘
```

## FAQ

**Is this audited?**
Not yet. This is a prototype. Do not use it with real money on mainnet until it has been professionally audited.

**Why Ethereum mainnet and not an L2?**
Escrow contracts hold other people's money. They need the strongest security guarantees available. Ethereum mainnet has ~$115B in staked ETH securing it, the strongest censorship resistance (post-FOCIL), and no operator that can pause or upgrade the chain. A full agreement lifecycle costs ~$1-2.50 in gas -- acceptable for agreements of $50+.

**Why not use Chainlink for the oracle?**
Chainlink is optimized for continuous data feeds (price oracles, VRF). Handshake verifies discrete conditions ("does this URL return 200?"). The trust model is also different -- Handshake's oracle runs in a TEE (Trusted Execution Environment) so the verification logic is tamper-proof, rather than relying on token-staked node operators.

**Can agents use this?**
Yes. The Python oracle and CLI are designed to be called programmatically. The x402 demo shows an agent autonomously paying for a service. A full Agent SDK is planned.

**What if the oracle goes offline?**
Every agreement has a deadline. If no attestation is submitted by the deadline, the payer can reclaim their funds. Both parties can also mutually agree to release or refund at any time, bypassing the oracle entirely.

**What if the parties disagree?**
The protocol handles objective, verifiable conditions. For subjective disagreements ("the work wasn't good enough"), both parties need to agree on the outcome via mutual release or refund. Future versions may integrate with decentralized arbitration (e.g., Kleros).

## License

MIT

## Contributing

This project has no governance token, no foundation, and no roadmap beyond "build the thing and make it work." If you want to contribute, open a PR.
