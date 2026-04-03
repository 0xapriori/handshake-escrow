"""
Handshake Oracle Service

Polls for funded Agreement contracts and checks URL_RETURNS_200 conditions.
When a condition is met, submits an attestation transaction to release funds.

Prototype: single oracle address, no TEE attestation verification on-chain.
Production: oracle runs inside TDX enclave with attestation proof.
"""

import json
import logging
import os
import sys
import time

import requests
from dotenv import load_dotenv
from web3 import Web3

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("handshake-oracle")

# Load ABI from Foundry output
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
ABI_PATH = os.path.join(PROJECT_ROOT, "out", "Agreement.sol", "Agreement.json")


def load_agreement_abi():
    with open(ABI_PATH) as f:
        artifact = json.load(f)
    return artifact["abi"]


def check_url_returns_200(url: str, timeout: int = 10) -> bool:
    """Check if a URL returns HTTP 200."""
    try:
        resp = requests.get(url, timeout=timeout, allow_redirects=True)
        return resp.status_code == 200
    except requests.RequestException as e:
        log.warning(f"URL check failed for {url}: {e}")
        return False


def parse_condition(condition_spec: dict) -> tuple[str, dict]:
    """Parse a condition specification and return (type, params)."""
    return condition_spec["type"], condition_spec.get("params", {})


class OracleService:
    def __init__(
        self,
        rpc_url: str,
        private_key: str,
        poll_interval: int = 30,
    ):
        self.w3 = Web3(Web3.HTTPProvider(rpc_url))
        self.account = self.w3.eth.account.from_key(private_key)
        self.abi = load_agreement_abi()
        self.poll_interval = poll_interval
        self.watched: dict[str, dict] = {}  # address -> condition spec

        log.info(f"Oracle address: {self.account.address}")
        log.info(f"Connected to chain: {self.w3.eth.chain_id}")

    def watch(self, agreement_address: str, condition_spec: dict):
        """Add an agreement to the watch list."""
        self.watched[agreement_address] = condition_spec
        log.info(f"Watching agreement {agreement_address}")

    def unwatch(self, agreement_address: str):
        """Remove an agreement from the watch list."""
        self.watched.pop(agreement_address, None)
        log.info(f"Unwatched agreement {agreement_address}")

    def check_and_attest(self, agreement_address: str, condition_spec: dict) -> bool:
        """Check condition and submit attestation if met. Returns True if attested."""
        contract = self.w3.eth.contract(
            address=Web3.to_checksum_address(agreement_address),
            abi=self.abi,
        )

        # Check contract state
        state = contract.functions.state().call()
        if state != 1:  # State.Funded
            log.info(f"{agreement_address}: not in Funded state (state={state}), skipping")
            self.unwatch(agreement_address)
            return False

        # Check deadline
        deadline = contract.functions.deadline().call()
        current_time = self.w3.eth.get_block("latest")["timestamp"]
        if current_time > deadline:
            log.info(f"{agreement_address}: deadline passed, skipping")
            self.unwatch(agreement_address)
            return False

        # Check condition
        cond_type, params = parse_condition(condition_spec)

        if cond_type == "URL_RETURNS_200":
            url = params["url"]
            condition_met = check_url_returns_200(url)
            log.info(f"{agreement_address}: URL check {url} -> {condition_met}")
        else:
            log.warning(f"{agreement_address}: unknown condition type {cond_type}")
            return False

        if not condition_met:
            return False

        # Submit attestation
        log.info(f"{agreement_address}: condition met, submitting attestation...")
        tx = contract.functions.submitAttestation(True).build_transaction({
            "from": self.account.address,
            "nonce": self.w3.eth.get_transaction_count(self.account.address),
            "gas": 100_000,
            "maxPriorityFeePerGas": self.w3.to_wei(1, "gwei"),
            "maxFeePerGas": max(self.w3.eth.gas_price * 2, self.w3.to_wei(2, "gwei")),
        })

        signed = self.account.sign_transaction(tx)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

        if receipt["status"] == 1:
            log.info(f"{agreement_address}: attestation submitted, tx={tx_hash.hex()}")
            self.unwatch(agreement_address)
            return True
        else:
            log.error(f"{agreement_address}: attestation tx reverted, tx={tx_hash.hex()}")
            return False

    def run(self):
        """Main polling loop."""
        log.info(f"Oracle service started, polling every {self.poll_interval}s")

        while True:
            # Copy keys since we may modify the dict during iteration
            addresses = list(self.watched.keys())

            if not addresses:
                log.debug("No agreements to watch")
            else:
                log.info(f"Checking {len(addresses)} agreement(s)...")

            for addr in addresses:
                spec = self.watched.get(addr)
                if spec is None:
                    continue
                try:
                    self.check_and_attest(addr, spec)
                except Exception as e:
                    log.error(f"Error checking {addr}: {e}")

            time.sleep(self.poll_interval)


def main():
    rpc_url = os.environ.get("RPC_URL")
    private_key = os.environ.get("ORACLE_PRIVATE_KEY")

    if not rpc_url or not private_key:
        print("Set RPC_URL and ORACLE_PRIVATE_KEY environment variables")
        sys.exit(1)

    poll_interval = int(os.environ.get("POLL_INTERVAL", "30"))

    service = OracleService(rpc_url, private_key, poll_interval)

    # Load watched agreements from env or stdin
    # Format: WATCH_AGREEMENTS='[{"address": "0x...", "condition": {"type": "URL_RETURNS_200", "params": {"url": "..."}}}]'
    watch_json = os.environ.get("WATCH_AGREEMENTS", "[]")
    agreements = json.loads(watch_json)
    for a in agreements:
        service.watch(a["address"], a["condition"])

    service.run()


if __name__ == "__main__":
    main()
