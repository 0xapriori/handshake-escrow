# Programmable Payments on Ethereum: Design Document

**A CROPS-aligned conditional payment protocol for humans and agents**

*Draft — April 2, 2026*

---

## tl;dr

- **Smart contracts can replace legal contracts for service agreements — but nobody has built the product.** The crypto industry obsesses over swaps, lending, and yield while ignoring the most basic use case: "pay someone when they finish the job."
- **Conditional payments are the primitive.** Not streaming, not invoicing — payments that release when a verifiable condition is met. "Podcast published? Pay the editor. PR merged? Pay the contractor. Model trained and benchmarked? Pay the compute provider."
- **Agents can't sue.** They have no legal standing. A conditional smart contract with oracle verification is the *only* enforceable agreement available to an AI agent hiring a human (or another agent). This isn't speculative — it's the necessary infrastructure for an agentic economy.
- **The oracle runs in a TEE (TDX).** Condition verification must be trustless and tamper-proof. The oracle attests to real-world state from inside a confidential computing enclave.
- **Must pass the walkaway test.** No admin keys, no governance token, no foundation dependency. If every contributor disappears tomorrow, the contracts and oracle network continue functioning.

---

## Table of Contents

1. [The Gap](#1-the-gap)
2. [Product Thesis](#2-product-thesis)
3. [CROPS Alignment](#3-crops-alignment)
4. [Architecture](#4-architecture)
5. [Agreement Specification](#5-agreement-specification)
6. [Oracle Design](#6-oracle-design)
7. [Smart Contract Design](#7-smart-contract-design)
8. [Agent Integration](#8-agent-integration)
9. [Privacy Considerations](#9-privacy-considerations)
10. [What Exists Today (and Why It's Not This)](#10-what-exists-today-and-why-its-not-this)
11. [Ethereum Mainnet Rationale](#11-ethereum-mainnet-rationale)
12. [Open Questions](#12-open-questions)
13. [Prototype Scope](#13-prototype-scope)

---

## 1. The Gap

The crypto ecosystem has built sophisticated infrastructure for financial primitives — decentralized exchanges, lending protocols, liquid staking, restaking, prediction markets. These are impressive but they all serve one constituency: people managing capital.

Meanwhile, the most common economic interaction on earth — **"I'll pay you when you do the thing"** — has zero credible onchain infrastructure.

Legal contracts handle this today. They are:
- **Expensive** — lawyer fees, notarization, jurisdiction-specific boilerplate
- **Slow to enforce** — courts, mediation, months or years of process
- **Inaccessible** — most freelancer/contractor relationships have no formal contract at all
- **Assumes human parties** — requires legal personhood, physical jurisdiction, ability to appear in court

Smart contracts can solve all four. The missing piece is not the technology — it's the product layer that makes conditional payments as easy to set up as a Venmo request, but with trustless enforcement.

### Why now

Three converging forces:

1. **Ethereum gas costs are sustainably low.** The Strawmap's scaling trajectory (Glamsterdam BALs, multidimensional gas, continued blob scaling) means mainnet execution costs will continue declining. Deploying an escrow contract is economically viable for payments as small as a few hundred dollars.

2. **Account abstraction is maturing.** EIP-7702 is live. EIP-8141 (Frame Transactions) lands after Hegota. Smart wallets with gas sponsorship and token-based fee payment mean end users don't need to hold ETH or understand gas. A contractor can receive USDC from an escrow contract without ever touching the protocol's native token.

3. **Agents need contracts, not lawyers.** AI agents are already performing economic work — writing code, generating content, managing infrastructure. They need a programmatic way to enter agreements, verify completion, and release payment. Legal contracts are meaningless to them. Smart contracts are native.

---

## 2. Product Thesis

### The core primitive

An **Agreement** is a smart contract between two parties (the **payer** and the **payee**) that escrows funds and releases them when one or more **conditions** are verified by an **oracle**.

```
Payer deposits funds → Contract escrows → Oracle verifies condition → Funds release to payee
                                          (or)
                                          Deadline expires → Funds return to payer
```

### Near-term use case: Humans paying contractors

A podcaster hires an editor. Instead of a handshake, invoice, and hope:

1. Podcaster opens the app, describes the agreement: "Edit episode 47 and publish to RSS feed by April 15"
2. The app translates this into structured conditions: `RSS_FEED_CONTAINS(url, episode_id) AND BEFORE(timestamp)`
3. Both parties review and sign the agreement (wallet signatures)
4. Payer deposits 500 USDC into the escrow contract
5. Editor does the work, publishes the episode
6. Oracle (running in TDX) checks the RSS feed, verifies the episode exists
7. Contract releases 500 USDC to the editor's address

No invoicing. No "net 30." No chasing payments. No legal overhead.

### Long-term use case: Agents paying humans (and other agents)

An AI agent managing a podcast pipeline needs cover art generated:

1. Agent posts a task with conditions: "Deliver 1400x1400 PNG to IPFS, matching style guide hash, human-verified quality score > 0.8"
2. Human artist (or another agent) accepts the task
3. Agent deposits payment into escrow
4. Artist delivers, oracle verifies
5. Payment releases

The agent doesn't need a bank account, a legal identity, or a lawyer. It needs a wallet and this protocol.

---

## 3. CROPS Alignment

The EF's March 2026 CROPS Mandate defines four non-negotiable properties. Any product aspiring to be core Ethereum infrastructure must satisfy all four as an "indivisible whole."

### Censorship Resistance

- **No admin keys.** Once an agreement contract is deployed, no party (including the protocol developers) can freeze, redirect, or censor the funds.
- **No allowlists/blocklists.** Any address can create or participate in agreements.
- **FOCIL-compatible.** Agreement creation and oracle attestation transactions can reach the chain through 17 independent actors (proposer + 16 FOCIL includers) post-Hegota, making censorship of specific agreements practically impossible.
- **No relay dependency.** The protocol does not depend on any off-chain relay, sequencer, or intermediary for transaction inclusion.

### Open Source and Free

- **All contracts, oracle code, and frontend are open source** under a permissive license (MIT or Apache 2.0).
- **Forkable.** Anyone can deploy their own instance of the entire stack. The contracts are self-contained — no dependency on any proprietary service.
- **No protocol fee.** The contracts do not extract rent. (Individual oracle operators may charge for attestation gas costs, but the protocol itself is free.)
- **Source Seppuku compatible.** The license cannot be changed. If it could, the protocol would fail the walkaway test.

### Privacy

- **Agreement details can be private.** The condition specification and terms can be stored as a hash on-chain, with the full terms shared only between parties (encrypted, off-chain). The oracle verifies against the hash.
- **Compatible with shielded payments.** As Ethereum moves toward native privacy (Strawmap "Private L1"), the escrow mechanism should support shielded deposits and withdrawals.
- **No public registry of agreements.** The protocol does not maintain an indexable list of all agreements. Each agreement is an independent contract or a state entry within a factory — discoverable only if you know the address.
- **Minimal on-chain footprint.** Only the escrow state, condition hash, and oracle attestation need to be on-chain. All human-readable terms stay off-chain.

### Security

- **Simplicity.** The core escrow contract should be under 200 lines of Solidity. Complexity is the enemy of security.
- **Governance minimization.** No governance token. No DAO vote to upgrade contracts. No multisig with special powers. Contracts are immutable once deployed.
- **Walkaway test: PASS.** If every developer, every oracle operator, and every frontend host disappeared tomorrow:
  - Existing agreements continue functioning (contracts are on-chain and immutable)
  - Oracle attestations already submitted remain valid
  - Funds in escrow are recoverable (timeout returns to payer)
  - Anyone can run a new oracle node (open source, TEE-attested)
  - Anyone can host a new frontend (static site, open source)
  - The protocol requires zero ongoing maintenance to continue operating

---

## 4. Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    AGREEMENT UI                          │
│  (Web app / CLI / Agent SDK)                            │
│  - Define conditions in natural language or structured   │
│  - Preview generated contract parameters                │
│  - Sign and deploy                                      │
└──────────────────┬──────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────┐
│              AGREEMENT COMPILER                          │
│  - Parses structured conditions                         │
│  - Generates constructor args for escrow contract       │
│  - Produces condition specification (hashed on-chain)   │
└──────────────────┬──────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────┐
│           ESCROW CONTRACT (Ethereum Mainnet)            │
│  - Holds funds in escrow                                │
│  - Accepts oracle attestations                          │
│  - Releases funds on condition met                      │
│  - Returns funds on timeout                             │
│  - Supports partial release / milestones                │
└──────────────────┬──────────────────────────────────────┘
                   ▲
                   │ attestation tx
┌─────────────────────────────────────────────────────────┐
│              ORACLE SERVICE (TDX Enclave)                │
│  - Runs condition verification logic inside TEE         │
│  - Fetches external data (APIs, RSS, URLs, IPFS)        │
│  - Produces signed attestation with TEE proof           │
│  - Submits attestation to escrow contract               │
│  - Condition logic is deterministic and auditable       │
└─────────────────────────────────────────────────────────┘
```

### Why this separation matters

- **The UI is disposable.** If the frontend disappears, someone builds another one. Or uses the CLI. Or calls the contracts directly.
- **The compiler is deterministic.** Given the same structured input, it always produces the same contract parameters. No hidden logic.
- **The contract is immutable.** Deployed once, never upgraded. No proxy pattern, no UUPS.
- **The oracle is replaceable.** Any TEE-attested node running the open-source oracle software can submit attestations. The contract verifies the TEE attestation, not the identity of the operator.

---

## 5. Agreement Specification

### Condition types (initial set)

| Condition | Verification Method | Example |
|-----------|-------------------|---------|
| `URL_RETURNS_200` | HTTP GET from TEE | "Website is live at this URL" |
| `RSS_CONTAINS` | RSS feed parse from TEE | "Podcast episode published to feed" |
| `IPFS_HASH_EXISTS` | IPFS gateway check from TEE | "File delivered to IPFS" |
| `GITHUB_PR_MERGED` | GitHub API from TEE | "Pull request merged to main" |
| `ONCHAIN_EVENT` | Direct chain read (no TEE needed) | "NFT minted" / "Token transferred" |
| `ONCHAIN_STATE` | Direct chain read (no TEE needed) | "Contract deployed at address" |
| `MULTI_SIG_APPROVAL` | N-of-M wallet signatures | "Both parties confirm delivery" |
| `TIMESTAMP` | Block timestamp | "Before deadline X" |

### Condition composition

Conditions can be combined with `AND`, `OR`, and `THEN` (sequential):

```
(RSS_CONTAINS(feed_url, episode_title) AND BEFORE(apr_15_2026))
OR
MULTI_SIG_APPROVAL(payer, payee)  // manual override if both agree
```

### Milestone support

An agreement can specify multiple milestones, each with its own conditions and payment amount:

```
Milestone 1: "Deliver rough cut" → 200 USDC (condition: IPFS_HASH_EXISTS)
Milestone 2: "Publish final episode" → 300 USDC (condition: RSS_CONTAINS)
```

### Structured specification format

```json
{
  "version": "1.0",
  "payer": "0x...",
  "payee": "0x...",
  "token": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  "milestones": [
    {
      "amount": "500000000",
      "conditions": {
        "type": "AND",
        "children": [
          {
            "type": "RSS_CONTAINS",
            "params": {
              "feed_url": "https://example.com/feed.xml",
              "match": "Episode 47"
            }
          },
          {
            "type": "BEFORE",
            "params": {
              "timestamp": 1744675200
            }
          }
        ]
      },
      "deadline": 1744675200
    }
  ],
  "dispute_timeout": 259200,
  "fallback": "RETURN_TO_PAYER"
}
```

The full specification is hashed (keccak256) and stored on-chain. The human-readable JSON is shared between parties off-chain (encrypted with their public keys).

---

## 6. Oracle Design

### Trust model

The oracle is the critical trust component. It bridges real-world state to on-chain attestation. The design must ensure:

1. **The oracle cannot lie** — TEE attestation proves the code executed inside a secure enclave, untampered
2. **The oracle cannot be bribed** — the operator cannot modify the verification logic (it's sealed in the TEE)
3. **The oracle cannot be censored** — anyone can run an oracle node; the contract accepts attestations from any TEE-verified source
4. **The oracle cannot see private data unnecessarily** — it fetches only the specific data needed for condition verification

### TEE architecture (Intel TDX)

```
┌─────────────────────────────────────────┐
│           TDX Trust Domain               │
│                                         │
│  ┌─────────────────────────────────┐    │
│  │  Condition Verifier              │    │
│  │  - Deterministic verification    │    │
│  │  - Fetches external data         │    │
│  │  - Returns boolean + evidence    │    │
│  └─────────────┬───────────────────┘    │
│                │                         │
│  ┌─────────────▼───────────────────┐    │
│  │  Attestation Signer              │    │
│  │  - Signs result with enclave key │    │
│  │  - Includes TDX attestation      │    │
│  │  - Produces on-chain tx          │    │
│  └─────────────────────────────────┘    │
│                                         │
│  Code hash: 0xABC... (verifiable)       │
│  Measurement: TDX report attestation    │
└─────────────────────────────────────────┘
```

### Verification flow

1. Oracle node polls for pending agreements (or is triggered by a party)
2. TDX enclave loads the condition specification
3. Enclave executes verification logic (HTTP fetch, API call, chain read)
4. Enclave produces a signed attestation: `{agreement_id, condition_met: true/false, evidence_hash, timestamp}`
5. Attestation includes TDX report — anyone can verify the code that ran
6. Attestation is submitted as a transaction to the escrow contract
7. Contract verifies TDX attestation signature and releases/holds funds

### Oracle decentralization path

**Phase 1 (Prototype):** Single oracle operator running in TDX. Trust comes from the TEE attestation, not the operator's identity.

**Phase 2:** Multiple independent oracle operators. Agreement specifies a threshold (e.g., 2-of-3 attestations required). Operators are incentivized by small attestation fees paid from the escrow.

**Phase 3:** Permissionless oracle network. Anyone running TEE-attested oracle software can submit attestations. Sybil resistance comes from TEE uniqueness attestation, not staking or reputation.

### What the oracle does NOT do

- **No price feeds.** This is not Chainlink. The oracle verifies discrete conditions (URL exists, file published, PR merged), not continuous data streams.
- **No subjective judgments.** "Is the work good quality?" is NOT an oracle condition. Subjective assessment requires multi-sig approval between parties, not automated verification.
- **No key custody.** The oracle never holds funds or signing keys for user wallets.

---

## 7. Smart Contract Design

### Core contracts

**AgreementFactory.sol** — Deploys new agreement instances. Stateless. No owner. No upgradeability.

**Agreement.sol** — The escrow contract for a single agreement.

```solidity
// Simplified — illustrative, not production
contract Agreement {
    address public payer;
    address public payee;
    IERC20 public token;
    uint256 public amount;
    bytes32 public conditionHash;
    uint256 public deadline;
    
    // TEE attestation verification
    address public oracleRegistry;  // verifies TDX attestations
    
    enum State { Funded, Released, Refunded, Disputed }
    State public state;
    
    function fund() external;           // payer deposits
    function submitAttestation(         // oracle submits proof
        bool conditionMet,
        bytes calldata tdxAttestation
    ) external;
    function claimTimeout() external;   // payer reclaims after deadline
    function mutualRelease() external;  // both parties agree to release
    function mutualRefund() external;   // both parties agree to refund
}
```

**OracleRegistry.sol** — Verifies TDX attestations. Maps code measurement hashes to accepted oracle software versions. Immutable after deployment (new versions require a new registry — old agreements keep working with old registry).

### Design principles

- **No proxy pattern.** Each agreement is a standalone contract. No upgradeable proxies, no diamond pattern. What you deploy is what runs forever.
- **No admin functions.** Zero `onlyOwner` modifiers. Zero special-role addresses (other than payer, payee, and the TEE-verified oracle).
- **Minimal state.** The contract stores only what it needs: parties, amount, condition hash, deadline, state. Everything else lives off-chain.
- **ETH and ERC-20 support.** Escrow works with native ETH or any ERC-20 token (USDC, DAI, etc.).
- **Mutual override.** Both parties can always agree to release or refund regardless of oracle state. This is the "human override" — if the oracle is wrong or conditions change, the parties can resolve it themselves.

### Gas considerations

On current Ethereum mainnet with Glamsterdam optimizations:
- Agreement deployment: ~200-300k gas (~$0.50-1.50 at current prices)
- Funding: ~60k gas (~$0.15-0.30)
- Oracle attestation + release: ~80k gas (~$0.20-0.40)
- Total lifecycle cost: ~$1-2.50

This is viable for agreements of $50+. For micro-agreements (agent-to-agent, sub-$10), batching or L2 deployment may be needed — but the canonical contracts live on mainnet.

---

## 8. Agent Integration

### Why agents need this

AI agents are increasingly performing economic work: writing code, generating content, managing infrastructure, conducting research. Today, agent payments happen through:

- Centralized platforms (Fiverr, Upwork) that require human accounts
- Direct wallet transfers with zero enforcement (trust-based)
- Proprietary API billing (OpenAI, Anthropic) that only flows one direction

None of these work for **agents paying humans** or **agents paying agents** for arbitrary services. There is no trustless, programmatic way for an agent to say "I'll pay you 50 USDC if you do X" and have that be enforceable.

### Agent SDK

```python
from programmable_payments import AgreementClient

client = AgreementClient(
    wallet=agent_wallet,
    rpc_url="https://eth-mainnet.g.alchemy.com/v2/...",
)

# Agent creates an agreement
agreement = await client.create_agreement(
    payee="0x...",  # contractor address
    token="USDC",
    amount=500,
    conditions=[
        Condition.github_pr_merged(
            repo="org/repo",
            pr_number=1234,
        ),
    ],
    deadline=datetime(2026, 4, 15),
)

# Agent funds the agreement
await agreement.fund()

# Oracle monitors and releases automatically when PR is merged
```

### Agent-to-agent agreements

Two agents can negotiate terms programmatically:

```python
# Agent A proposes
proposal = Agreement.propose(
    payee=agent_b.address,
    amount=100,  # USDC
    conditions=[
        Condition.ipfs_hash_exists(expected_cid="Qm..."),
    ],
)

# Agent B accepts (signs the proposal)
signed = agent_b.sign(proposal)

# Agreement is deployed and funded
agreement = await client.deploy_and_fund(signed)
```

This creates a **trustless commerce layer for agents.** No platform intermediary. No legal system. No human intervention required. Just cryptographic guarantees.

### x402 and EIP-8141 compatibility

- **x402 (HTTP 402 Payment Required):** Agreements can be triggered by x402 responses — a server returns a 402 with agreement terms, the agent deploys the escrow, and the server fulfills the request knowing payment is guaranteed upon delivery.
- **EIP-8141 Frame Transactions:** Agent wallets using account abstraction can batch agreement creation + funding into a single frame transaction, with gas paid in USDC via paymaster. The agent never needs to hold ETH.

---

## 9. Privacy Considerations

### What must be on-chain

- Escrow state (funded/released/refunded)
- Condition hash (keccak256 of the full specification — reveals nothing about the terms)
- Token address and amount (necessary for the ERC-20 transfer)
- Party addresses (payer and payee)

### What stays off-chain

- Human-readable agreement terms
- Condition specification details (what URL, what RSS feed, etc.)
- Communication between parties
- Dispute evidence

### Privacy roadmap

**Phase 1:** Amounts and addresses are visible on-chain (standard ERC-20 transfers). Condition terms are private (only hash on-chain).

**Phase 2:** Integrate with privacy pools / shielded transfers as Ethereum's native privacy matures. Payer deposits from a shielded pool, payee withdraws to a shielded pool. Only the escrow contract knows the parties.

**Phase 3:** Full privacy — amount, parties, and conditions all shielded. ZK proof that "a valid attestation was submitted for this agreement" without revealing which agreement or what the conditions were. This aligns with the Strawmap's "Private L1" north star.

---

## 10. What Exists Today (and Why It's Not This)

| Project | What It Does | Why It's Not This |
|---------|-------------|-------------------|
| **Sablier** | Token streaming (linear unlock over time) | Time-based only. No conditional logic. No oracle. |
| **Request Network** | Invoicing and payment requests | Invoices, not escrow. No enforcement. Payer can ignore. |
| **Superfluid** | Programmable money streams | Streaming primitive, not conditional escrow. |
| **Kleros** | Decentralized arbitration | Dispute resolution, not agreement execution. Requires human jurors. |
| **OpenZeppelin Escrow** | Basic escrow library | Building block, not a product. No oracle, no conditions, no UI. |
| **Chainlink** | Oracle network | Price feeds and VRF. Not designed for discrete condition verification. Requires LINK staking. Not TEE-based. |
| **Aragon / DAOhaus** | DAO governance + treasury | Governance overhead. Not for bilateral agreements. |
| **Gnosis Safe** | Multi-sig wallet | Can do multi-sig release but no automated conditions. |

**The gap:** Nobody has built the **product** — the opinionated stack that goes from "I want to pay someone when they finish a task" to a deployed, oracle-monitored, automatically-settling escrow contract. The primitives exist. The product doesn't.

---

## 11. Ethereum Mainnet Rationale

### Why not an L2?

The question deserves a direct answer: **because this is legal infrastructure, and legal infrastructure needs the strongest possible guarantees.**

1. **Security budget.** Ethereum mainnet has ~$115B in staked ETH securing it. No L2 comes close. For a protocol that holds other people's money in escrow, security is non-negotiable.

2. **Walkaway test.** L2s have operators. Sequencers can go offline. Bridges can be paused. Base is run by Coinbase. Arbitrum has a security council with upgrade powers. Ethereum mainnet is the only chain where you can deploy a contract today and know it will execute identically in 10 years without anyone's permission.

3. **Censorship resistance.** Post-Glamsterdam (ePBS) and post-Hegota (FOCIL), Ethereum mainnet will have the strongest censorship resistance guarantees of any blockchain. Agreement transactions get included through 17 independent actors per slot. No L2 offers this.

4. **Credible neutrality.** Ethereum is not run by a company. It has no CEO, no board, no shareholders. For infrastructure that governs economic agreements between parties, neutrality of the settlement layer matters.

5. **Gas is cheap enough.** A full agreement lifecycle costs ~$1-2.50 today and will get cheaper with Glamsterdam's gas repricing. For agreements worth $50+, this is negligible. This is not a high-frequency trading protocol — it's escrow. One deployment, one funding tx, one release tx.

6. **Asset gravity.** Ethereum mainnet holds the most assets. USDC, DAI, and stablecoin liquidity are deepest on L1. The users and agents with money to escrow are already on mainnet.

### The Strawmap makes this better over time

- **Faster finality** → agreements settle faster (sub-minute finality by 2028)
- **Lower gas** → viable for smaller agreements
- **Native privacy** → private escrow becomes possible at the protocol level
- **Account abstraction** → agents and users can interact without holding ETH
- **FOCIL** → agreement transactions cannot be censored

Building on mainnet means every Strawmap upgrade automatically improves the protocol. No migration, no bridge, no L2-specific work.

---

## 12. Open Questions

### Oracle trust bootstrapping
How do we establish trust in the oracle software before there's a track record? TEE attestation proves code integrity, but who verifies the code does what it claims? **Proposed answer:** Open-source code + formal verification of condition checking logic + bug bounty.

### Subjective conditions
Some real agreements have subjective terms ("high quality," "satisfactory," "professional grade"). These can't be oracle-verified. **Proposed answer:** Subjective conditions always fall back to multi-sig approval between parties. The protocol is explicit: oracle conditions are objective and automatable; everything else requires human agreement. Future integration with reputation systems or decentralized arbitration (Kleros-style) could handle disputes on subjective terms.

### Oracle liveness
What if the oracle goes offline? **Proposed answer:** Deadline-based fallback. If no attestation is submitted by the deadline, funds return to payer. This is safe but punishes the payee for oracle failure. Phase 2 (multiple oracle operators) mitigates this.

### Cross-chain conditions
Can the oracle verify state on other chains? **Proposed answer:** Yes, but only through the TEE — the oracle fetches data from any source, including other chain RPCs. The condition specification includes the data source. No bridge required.

### Legal status
Are these agreements legally binding? **Proposed answer:** Probably not in most jurisdictions, and that's fine. The enforcement mechanism is cryptographic, not legal. The contract executes regardless of legal status. For users who want legal backing, the off-chain agreement terms could be structured as a legal contract with the smart contract serving as the enforcement mechanism — but this is outside the protocol's scope.

### MEV exposure
Could a searcher front-run an oracle attestation? **Proposed answer:** Minimal risk. The attestation either releases funds to the payee or doesn't. There's no price-sensitive ordering. A front-runner can't redirect the funds (payee address is fixed in the contract). Post-Hegota encrypted mempools would eliminate even theoretical MEV.

---

## 13. Prototype Scope

### What to build first

**V0: "Handshake" — Minimum viable conditional payment + x402 demo**

Two deliverables that together tell the full story: conditional escrow for human-to-human agreements, and x402 for agent-to-service payments.

#### Deliverable 1: Conditional Escrow

A working end-to-end flow for a single condition type: `URL_RETURNS_200`.

Components:
1. **Solidity contracts** — `Agreement.sol` + `AgreementFactory.sol` (no oracle registry yet — single trusted oracle address for prototype)
2. **Oracle service** — Python service running in a local TDX simulator (or standard process for dev), polling for pending agreements and checking URL conditions
3. **CLI tool** — Create agreement, fund it, check status, claim timeout
4. **One integration test** — Deploy contract, fund, simulate oracle attestation, verify release

#### Deliverable 2: x402 Payment Gateway

A demo server that gates an API endpoint behind an HTTP 402 paywall, settled via the same escrow contracts. This demonstrates the agent payment loop in ~30 seconds.

Flow:
1. Agent (or script) sends `GET /api/resource`
2. Server returns `402 Payment Required` with payment terms: `{amount, token, payee, condition: "ONCHAIN_EVENT(payment_received)"}`
3. Agent deploys + funds a micro-agreement (or direct transfer for simplicity)
4. Server detects payment on-chain, returns the resource
5. Done — no account, no API key, no subscription. Just pay and receive.

Components:
1. **x402 server** — Python (FastAPI), serves a paywalled endpoint, watches for on-chain payment
2. **x402 client** — Python script simulating an agent that hits the endpoint, parses the 402 response, pays, and retrieves the resource
3. **Demo script** — End-to-end demo that runs both sides and shows the full loop

**Why this matters for fundraising:** The x402 demo is the "aha" moment. Investors can watch an agent autonomously pay for a service with zero human intervention, zero platform dependency, zero legal overhead. It makes the thesis tangible in under a minute.

### What to defer

- Web UI (CLI first)
- TEE attestation verification on-chain (use simple ECDSA signature from known oracle address for prototype)
- Multiple oracle operators
- Privacy features
- Full agent SDK (build after core contracts are proven)
- Milestone/multi-condition agreements (single condition first)
- Dispute resolution
- x402 integration with the full escrow flow (prototype uses simplified direct payment for x402, full conditional escrow for the agreement flow — unifying them is a Phase 2 concern)

### Tech stack

- **Contracts:** Solidity, Foundry (test + deploy)
- **Oracle:** Python
- **x402 server:** Python (FastAPI)
- **CLI / x402 client:** Python
- **Chain:** Ethereum mainnet (deploy to Sepolia testnet first)

### Success criteria for prototype

**Escrow flow:**
1. A user can create a conditional payment agreement via CLI
2. Funds are escrowed in the contract
3. When the condition is met (URL returns 200), the oracle detects it and releases funds
4. When the deadline passes without condition met, the payer can reclaim funds
5. Both parties can mutually agree to release or refund at any time

**x402 flow:**
6. An agent script hits a paywalled endpoint and receives a 402 response
7. The agent pays on-chain (Sepolia testnet) without human intervention
8. The server detects payment and serves the resource
9. The entire flow completes programmatically in under 60 seconds

---

*This document is a living draft. The protocol has no governance token, no foundation, and no roadmap beyond "build the thing and make it work." If you're reading this, you can contribute.*
