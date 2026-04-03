# Handshake User Guide

**For people who know Ethereum but are new to Handshake.**

---

## What Is This?

Handshake lets you create payment agreements that enforce themselves. You deposit funds into a smart contract, and those funds automatically release to the other party when a verifiable condition is met — like a URL going live, a pull request getting merged, or a file appearing on IPFS.

Think of it as an escrow service with no escrow agent. The smart contract is the agent, and an oracle tells it when the job is done.

---

## The Two Roles

Every agreement has two parties:

- **Payer**: The person paying for work. They deposit funds into the escrow contract and set the terms.
- **Payee**: The person doing the work. They receive funds when the condition is met.

Both parties can see the agreement state at any time. Both must agree for a manual release or refund. Neither can unilaterally take the funds (unless the deadline passes — then the payer can reclaim).

---

## The Lifecycle of an Agreement

```
 ┌──────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
 │ CREATED  │ --> │ FUNDED   │ --> │ RELEASED │     │ REFUNDED │
 │          │     │          │ --> │          │ or  │          │
 └──────────┘     └──────────┘     └──────────┘     └──────────┘
   Payer            Payer            Oracle           Timeout or
   deploys          deposits         verifies         mutual
   contract         funds            condition        agreement
```

1. **Created**: The agreement contract exists on-chain but holds no funds.
2. **Funded**: The payer has deposited the agreed amount. Funds are locked in escrow.
3. **Released**: The oracle verified the condition was met. Funds have been sent to the payee.
4. **Refunded**: Either the deadline passed (payer reclaimed) or both parties agreed to refund.

Once an agreement reaches Released or Refunded, it's done. The contract is finished.

---

## Step-by-Step Walkthrough

### Scenario

You're a podcaster. You've hired a freelance editor to edit and publish Episode 47. You agree to pay them 0.05 ETH when the episode is live on your RSS feed.

### Step 1: Connect Your Wallet

Open the Handshake app in your browser. You'll see a "Connect Wallet" button.

Click it. MetaMask (or your injected wallet) will prompt you to connect. Make sure you're on the **Sepolia testnet** for testing or **Ethereum mainnet** for real agreements.

After connecting, you'll see your address and the network name in the top-right corner.

### Step 2: Create the Agreement

Click the **Create Agreement** tab. You'll see a form with these fields:

**Payee Address**
The Ethereum address of the person you're paying. This is where the funds go when the condition is met. You need to get this from your editor — it's their wallet address.

> Example: `0x742d35Cc6634C0532925a3b844Bc9e7595f2bD18`

**Oracle Address**
The address of the oracle that will check whether the condition has been met. In the current prototype, this is whoever is running the oracle service. For testing, you can use your own address and run the oracle yourself.

> *This is a UX gap we know about. In the future, there will be a public oracle registry so you don't have to know this upfront.*

**Token**
Choose between ETH (native Ether) or ERC-20 (like USDC). If you pick ERC-20, you'll need to paste the token's contract address.

For most agreements, ETH or USDC makes sense. USDC is better for fixed-price work because the dollar value doesn't fluctuate.

**Amount**
How much you're paying. If you selected ETH, enter the amount in ETH (e.g., `0.05`). If ERC-20, enter in human-readable units (e.g., `500` for 500 USDC).

**Condition URL**
This is the URL the oracle will check. When this URL returns an HTTP 200 response (meaning "the page exists and loaded successfully"), the condition is considered met.

For our podcast example, this would be the URL where the episode will be published:

> Example: `https://mypodcast.com/episodes/47`

Right now the URL doesn't need to exist — it just needs to exist by the deadline. The oracle will keep checking until it does.

**Deadline (hours from now)**
How many hours the payee has to complete the work. After this deadline:
- The oracle can no longer release the funds
- The payer can reclaim the escrowed funds

Set this generously. If you agree on a one-week deadline, enter `168` (7 days x 24 hours).

### Step 3: Deploy the Contract

Click **Create Agreement**. MetaMask will pop up asking you to confirm a transaction. This transaction deploys a new escrow contract to Ethereum.

**What you're paying for**: Gas to deploy the contract. On Sepolia this is free (testnet ETH). On mainnet this costs roughly $0.50-1.50.

After the transaction confirms, you'll see a success screen showing:
- The deployed **contract address** with a copy button
- A **shareable link** you can send to your counterparty
- A button to **View & Fund** the agreement

### Step 4: Fund the Agreement

Click **View & Fund Agreement** (or navigate to the agreement from the **My Agreements** tab). You'll see all the agreement details: payer (you), payee, oracle, amount, deadline, and the current state: **Created**.

Click **Fund [amount]**. MetaMask will prompt you to confirm a transaction that sends the agreed amount from your wallet into the escrow contract. For ERC-20 tokens, you'll first approve the token transfer, then fund.

After the transaction confirms, the state changes to **Funded**. The funds are now locked in the contract. You can't take them back unilaterally (unless the deadline passes).

### Step 5: Share with the Payee

Click **Copy Link** on the agreement detail page. Send this link to your editor. When they open it and connect their wallet, they'll see:

- The amount escrowed
- The deadline
- The current state (Funded)
- That their address is the payee (marked with a "you" badge)
- Links to every address on Etherscan

This gives them confidence that the payment is real and locked. They can start working.

The agreement also appears in both parties' **My Agreements** tab, so neither party needs to save the address manually.

### Step 6: Wait for the Work to Get Done

Your editor does the work and publishes Episode 47 to your RSS feed. The episode URL now returns HTTP 200.

### Step 7: Oracle Verifies and Releases

The oracle service is monitoring the condition URL. When it detects that the URL returns 200, it submits an attestation transaction to the escrow contract.

The contract verifies the attestation came from the authorized oracle, then transfers the escrowed funds to the payee's address.

The state changes to **Released**. The agreement is complete.

Neither party needs to do anything for this step — it's automatic.

### Step 8: Verify (Optional)

Both parties can check the agreement status at any time by looking it up in the View Agreement tab. They can also see the transactions on Etherscan.

---

## What If Things Go Wrong?

### The payee doesn't deliver by the deadline

The state stays at Funded. After the deadline passes, the payer goes to View Agreement and clicks **Claim Timeout**. The escrowed funds return to the payer's wallet. The state changes to Refunded.

### Both parties want to cancel early

Both the payer and payee click **Approve Refund** in the View Agreement tab. When both have approved, the funds return to the payer. The state changes to Refunded.

### The work is done but the oracle hasn't picked it up

The payee can ask the payer to approve a manual release. Both parties click **Approve Release** in the View Agreement tab. When both have approved, the funds go to the payee. The state changes to Released. No oracle needed.

### The oracle goes offline

The oracle not submitting an attestation doesn't trap the funds. Two options:
1. Both parties mutually approve release or refund
2. After the deadline, the payer claims timeout

Funds are never permanently locked.

### The payer and payee disagree

The protocol doesn't handle subjective disputes. If one party thinks the work was done and the other doesn't, they need to resolve it themselves. Mutual release requires both signatures — neither party can force the other.

---

## Current Limitations (Prototype)

Things that work today but are rough around the edges:

1. **Only one condition type.** The oracle currently only checks `URL_RETURNS_200` — whether a URL loads. More conditions (GitHub PR merged, file on IPFS, on-chain event) are planned.

2. **Oracle setup is manual.** Someone has to run the oracle service and point it at the agreement. There's no public oracle network yet.

3. **No notifications.** You don't get alerted when funds are released or a deadline is approaching. You have to check manually or refresh the agreement page.

4. **No human-readable terms on-chain.** The condition details are stored as a hash on-chain. Both parties need to keep track of the actual terms (what URL, what deliverable) off-chain.

5. **Single milestone only.** Each agreement is one condition, one payment. Multi-milestone agreements (pay 200 for rough cut, then 300 for final) require deploying multiple agreements.

---

## Glossary

**Agreement**: A smart contract that holds funds in escrow and releases them when a condition is met.

**Attestation**: A signed statement from the oracle confirming that a condition has been met. Submitted as a transaction to the agreement contract.

**Condition**: A verifiable, objective check that determines whether funds should be released. Currently: "does this URL return HTTP 200?"

**Condition Hash**: A keccak256 hash of the condition specification, stored on-chain. Proves the condition terms haven't been altered without revealing the terms publicly.

**Deadline**: A Unix timestamp after which the payer can reclaim escrowed funds. Also prevents the oracle from submitting late attestations.

**Escrow**: Funds held by a smart contract on behalf of two parties. Neither party controls the funds directly — the contract enforces the rules.

**Factory**: The AgreementFactory contract that deploys new Agreement contracts. Stateless, no owner, no fees.

**Mutual Release**: Both parties agree to release funds to the payee, bypassing the oracle. Requires two separate transactions (one from each party).

**Mutual Refund**: Both parties agree to return funds to the payer. Requires two separate transactions (one from each party).

**Oracle**: A service that checks real-world conditions and reports the results on-chain. In Handshake, the oracle runs inside a secure enclave (TEE) so the verification logic is tamper-proof.

**Payee**: The party receiving payment when conditions are met. Typically the person doing the work.

**Payer**: The party depositing funds and defining the agreement terms. Typically the person commissioning the work.

**TEE (Trusted Execution Environment)**: A hardware-secured enclave (like Intel TDX) that runs code in isolation. Even the machine operator can't see or tamper with what's running inside. Used to ensure the oracle can't be bribed or manipulated.

**Walkaway Test**: The principle that Ethereum infrastructure must function even if its creators disappeared. Handshake passes this test — contracts are immutable, the oracle is open source, and there are no admin keys.

**x402**: The HTTP 402 Payment Required status code. Handshake uses this for agent-native payments: a server returns 402 with payment terms, the agent pays on-chain, and the server delivers the resource.
