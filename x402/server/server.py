"""
Handshake x402 Server

A demo API server that gates resources behind HTTP 402 Payment Required.
When an agent (or script) hits a paywalled endpoint, it receives payment
terms. After paying on-chain, the resource is served.

This is the "aha" demo: an agent autonomously pays for a service with
zero human intervention.
"""

import json
import logging
import os
import time

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from web3 import Web3

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("x402-server")

app = FastAPI(title="Handshake x402 Demo Server")

RPC_URL = os.environ.get("RPC_URL", "http://localhost:8545")
PAYEE_ADDRESS = os.environ.get("PAYEE_ADDRESS", "")
TOKEN_ADDRESS = os.environ.get("TOKEN_ADDRESS", "0x0000000000000000000000000000000000000000")
PRICE = int(os.environ.get("RESOURCE_PRICE", "1000000"))  # 1 USDC default

w3 = Web3(Web3.HTTPProvider(RPC_URL))

# Track payments: tx_hash -> confirmed
confirmed_payments: dict[str, bool] = {}

# Minimal ERC-20 ABI for balance/transfer event checking
ERC20_TRANSFER_TOPIC = Web3.keccak(text="Transfer(address,address,uint256)")


def check_payment(tx_hash: str) -> bool:
    """Verify a payment transaction sent the correct amount to the payee."""
    if tx_hash in confirmed_payments:
        return confirmed_payments[tx_hash]

    try:
        receipt = w3.eth.get_transaction_receipt(tx_hash)
    except Exception:
        return False

    if receipt["status"] != 1:
        return False

    is_eth = TOKEN_ADDRESS == "0x" + "0" * 40

    if is_eth:
        tx = w3.eth.get_transaction(tx_hash)
        paid = (
            tx["to"].lower() == PAYEE_ADDRESS.lower()
            and tx["value"] >= PRICE
        )
    else:
        # Check for ERC-20 Transfer event
        paid = False
        for log_entry in receipt["logs"]:
            if (
                log_entry["address"].lower() == TOKEN_ADDRESS.lower()
                and len(log_entry["topics"]) == 3
                and log_entry["topics"][0] == ERC20_TRANSFER_TOPIC
            ):
                to_addr = "0x" + log_entry["topics"][2].hex()[-40:]
                amount = int(log_entry["data"].hex(), 16)
                if to_addr.lower() == PAYEE_ADDRESS.lower() and amount >= PRICE:
                    paid = True
                    break

    confirmed_payments[tx_hash] = paid
    return paid


@app.get("/api/resource")
async def get_resource(request: Request):
    """
    Paywalled resource endpoint.

    Without payment: returns 402 with payment terms.
    With valid payment (X-Payment-Tx header): returns the resource.
    """
    tx_hash = request.headers.get("X-Payment-Tx")

    if tx_hash and check_payment(tx_hash):
        # Payment verified — serve the resource
        log.info(f"Payment verified: {tx_hash}")
        return JSONResponse(
            status_code=200,
            content={
                "data": "This is the premium resource content. "
                        "In production, this could be an API response, "
                        "a dataset, a model inference result, or any "
                        "digital service an agent needs.",
                "meta": {
                    "payment_tx": tx_hash,
                    "served_at": int(time.time()),
                },
            },
        )

    # No valid payment — return 402 with payment terms
    log.info(f"Returning 402 to {request.client.host}")
    return JSONResponse(
        status_code=402,
        content={
            "payment_required": True,
            "terms": {
                "payee": PAYEE_ADDRESS,
                "token": TOKEN_ADDRESS,
                "amount": str(PRICE),
                "chain_id": w3.eth.chain_id,
                "description": "Payment for API resource access",
            },
            "instructions": "Send payment to the payee address, then retry "
                            "with X-Payment-Tx header set to the transaction hash.",
        },
        headers={
            "X-Payment-Required": "true",
            "X-Payment-Payee": PAYEE_ADDRESS,
            "X-Payment-Amount": str(PRICE),
            "X-Payment-Token": TOKEN_ADDRESS,
        },
    )


@app.get("/health")
async def health():
    return {"status": "ok", "chain_id": w3.eth.chain_id, "payee": PAYEE_ADDRESS}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8402)
