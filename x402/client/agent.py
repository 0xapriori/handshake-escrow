"""
Handshake x402 Agent Client

Simulates an AI agent that:
1. Requests a paywalled resource
2. Receives 402 Payment Required with terms
3. Pays on-chain autonomously
4. Retries the request with proof of payment
5. Receives the resource

The entire flow happens programmatically with zero human intervention.
"""

import json
import logging
import os
import sys
import time

import requests as http
from dotenv import load_dotenv
from web3 import Web3

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s [AGENT] %(message)s")
log = logging.getLogger("x402-agent")

# Minimal ERC-20 ABI
ERC20_ABI = [
    {
        "inputs": [{"name": "to", "type": "address"}, {"name": "amount", "type": "uint256"}],
        "name": "transfer",
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "nonpayable",
        "type": "function",
    },
    {
        "inputs": [{"name": "account", "type": "address"}],
        "name": "balanceOf",
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
        "type": "function",
    },
]


def run_agent(server_url: str, rpc_url: str, private_key: str):
    """Execute the full x402 payment flow."""
    w3 = Web3(Web3.HTTPProvider(rpc_url))
    account = w3.eth.account.from_key(private_key)

    log.info(f"Agent wallet: {account.address}")
    log.info(f"Target: {server_url}/api/resource")
    print()

    # Step 1: Request the resource
    log.info("Step 1: Requesting resource...")
    resp = http.get(f"{server_url}/api/resource")

    if resp.status_code == 200:
        log.info("Resource already accessible (no payment needed)")
        print(json.dumps(resp.json(), indent=2))
        return

    if resp.status_code != 402:
        log.error(f"Unexpected status: {resp.status_code}")
        sys.exit(1)

    # Step 2: Parse payment terms
    terms = resp.json()["terms"]
    log.info("Step 2: Received 402 Payment Required")
    log.info(f"  Payee:  {terms['payee']}")
    log.info(f"  Token:  {terms['token']}")
    log.info(f"  Amount: {terms['amount']}")
    log.info(f"  Chain:  {terms['chain_id']}")
    print()

    payee = Web3.to_checksum_address(terms["payee"])
    token = terms["token"]
    amount = int(terms["amount"])
    is_eth = token == "0x" + "0" * 40

    # Step 3: Pay
    log.info("Step 3: Sending payment...")

    if is_eth:
        tx = {
            "from": account.address,
            "to": payee,
            "value": amount,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 21_000,
            "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
            "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
            "chainId": w3.eth.chain_id,
        }
    else:
        token_contract = w3.eth.contract(
            address=Web3.to_checksum_address(token), abi=ERC20_ABI
        )
        tx = token_contract.functions.transfer(payee, amount).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 100_000,
            "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
            "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
        })

    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    log.info(f"  Payment tx: {tx_hash.hex()}")

    # Wait for confirmation
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt["status"] != 1:
        log.error("  Payment transaction reverted!")
        sys.exit(1)
    log.info(f"  Confirmed in block {receipt['blockNumber']}")
    print()

    # Step 4: Retry with payment proof
    log.info("Step 4: Retrying request with payment proof...")
    resp = http.get(
        f"{server_url}/api/resource",
        headers={"X-Payment-Tx": tx_hash.hex()},
    )

    if resp.status_code == 200:
        log.info("Step 5: Resource received!")
        print()
        print("=== RESOURCE CONTENT ===")
        print(json.dumps(resp.json(), indent=2))
        print("========================")
        print()
        log.info("x402 flow completed successfully. Zero human intervention.")
    else:
        log.error(f"Unexpected status after payment: {resp.status_code}")
        print(resp.text)


def main():
    server_url = os.environ.get("X402_SERVER_URL", "http://localhost:8402")
    rpc_url = os.environ.get("RPC_URL")
    private_key = os.environ.get("AGENT_PRIVATE_KEY")

    if not rpc_url or not private_key:
        print("Set RPC_URL and AGENT_PRIVATE_KEY environment variables")
        sys.exit(1)

    run_agent(server_url, rpc_url, private_key)


if __name__ == "__main__":
    main()
