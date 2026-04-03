"""
Handshake CLI

Create, fund, and manage conditional payment agreements on Ethereum.
"""

import json
import os
import sys

import click
from dotenv import load_dotenv
from web3 import Web3

load_dotenv()

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
AGREEMENT_ABI_PATH = os.path.join(PROJECT_ROOT, "out", "Agreement.sol", "Agreement.json")
FACTORY_ABI_PATH = os.path.join(PROJECT_ROOT, "out", "AgreementFactory.sol", "AgreementFactory.json")


def load_abi(path):
    with open(path) as f:
        return json.load(f)["abi"]


def get_web3():
    rpc_url = os.environ.get("RPC_URL")
    if not rpc_url:
        click.echo("Error: set RPC_URL environment variable", err=True)
        sys.exit(1)
    return Web3(Web3.HTTPProvider(rpc_url))


def get_account(w3):
    key = os.environ.get("PRIVATE_KEY")
    if not key:
        click.echo("Error: set PRIVATE_KEY environment variable", err=True)
        sys.exit(1)
    return w3.eth.account.from_key(key)


@click.group()
def cli():
    """Handshake — Conditional payments on Ethereum"""
    pass


@cli.command()
@click.option("--factory", required=True, help="AgreementFactory contract address")
@click.option("--payee", required=True, help="Payee address")
@click.option("--oracle", required=True, help="Oracle address")
@click.option("--token", default="0x0000000000000000000000000000000000000000", help="ERC-20 token address (0x0 for ETH)")
@click.option("--amount", required=True, type=str, help="Amount in token's smallest unit")
@click.option("--condition-url", required=True, help="URL that must return 200")
@click.option("--deadline-hours", required=True, type=int, help="Hours from now until deadline")
def create(factory, payee, oracle, token, amount, condition_url, deadline_hours):
    """Create a new conditional payment agreement."""
    w3 = get_web3()
    account = get_account(w3)
    factory_abi = load_abi(FACTORY_ABI_PATH)

    factory_contract = w3.eth.contract(
        address=Web3.to_checksum_address(factory),
        abi=factory_abi,
    )

    # Build condition spec and hash
    condition_spec = {
        "type": "URL_RETURNS_200",
        "params": {"url": condition_url},
    }
    condition_json = json.dumps(condition_spec, sort_keys=True, separators=(",", ":"))
    condition_hash = Web3.keccak(text=condition_json)

    deadline = w3.eth.get_block("latest")["timestamp"] + (deadline_hours * 3600)

    click.echo(f"Creating agreement...")
    click.echo(f"  Payer:     {account.address}")
    click.echo(f"  Payee:     {payee}")
    click.echo(f"  Oracle:    {oracle}")
    click.echo(f"  Token:     {token}")
    click.echo(f"  Amount:    {amount}")
    click.echo(f"  Condition: {condition_json}")
    click.echo(f"  Deadline:  {deadline} ({deadline_hours}h from now)")

    tx = factory_contract.functions.createAgreement(
        Web3.to_checksum_address(payee),
        Web3.to_checksum_address(oracle),
        Web3.to_checksum_address(token),
        int(amount),
        condition_hash,
        deadline,
    ).build_transaction({
        "from": account.address,
        "nonce": w3.eth.get_transaction_count(account.address),
        "gas": 2_000_000,
        "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
        "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
    })

    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    click.echo(f"  Tx sent: {tx_hash.hex()}")

    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    if receipt["status"] != 1:
        click.echo("  ERROR: transaction reverted", err=True)
        sys.exit(1)

    # Parse logs to get agreement address
    logs = factory_contract.events.AgreementCreated().process_receipt(receipt)
    if logs:
        agreement_addr = logs[0]["args"]["agreement"]
        click.echo(f"  Agreement deployed: {agreement_addr}")

        # Save condition spec for oracle
        spec_file = os.path.join(SCRIPT_DIR, f"agreement_{agreement_addr[:10]}.json")
        with open(spec_file, "w") as f:
            json.dump({
                "address": agreement_addr,
                "condition": condition_spec,
                "deadline": deadline,
            }, f, indent=2)
        click.echo(f"  Condition spec saved: {spec_file}")
    else:
        click.echo("  WARNING: could not parse agreement address from logs", err=True)


@cli.command()
@click.option("--agreement", required=True, help="Agreement contract address")
@click.option("--amount", required=True, type=str, help="Amount in token's smallest unit")
@click.option("--token", default="0x0000000000000000000000000000000000000000", help="Token address (0x0 for ETH)")
def fund(agreement, amount, token):
    """Fund an agreement with escrowed payment."""
    w3 = get_web3()
    account = get_account(w3)
    agreement_abi = load_abi(AGREEMENT_ABI_PATH)

    contract = w3.eth.contract(
        address=Web3.to_checksum_address(agreement),
        abi=agreement_abi,
    )

    is_eth = token == "0x0000000000000000000000000000000000000000"

    if not is_eth:
        # Approve ERC-20 first
        erc20_abi = [
            {"inputs": [{"name": "spender", "type": "address"}, {"name": "amount", "type": "uint256"}],
             "name": "approve", "outputs": [{"name": "", "type": "bool"}],
             "stateMutability": "nonpayable", "type": "function"},
        ]
        token_contract = w3.eth.contract(
            address=Web3.to_checksum_address(token), abi=erc20_abi
        )
        approve_tx = token_contract.functions.approve(
            Web3.to_checksum_address(agreement), int(amount)
        ).build_transaction({
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gas": 100_000,
            "maxFeePerGas": w3.eth.gas_price * 2,
            "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
        })
        signed = account.sign_transaction(approve_tx)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
        click.echo(f"  ERC-20 approved: {tx_hash.hex()}")

    # Fund the agreement
    tx_args = {
        "from": account.address,
        "nonce": w3.eth.get_transaction_count(account.address),
        "gas": 200_000,
        "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
        "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
    }
    if is_eth:
        tx_args["value"] = int(amount)

    tx = contract.functions.fund().build_transaction(tx_args)
    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)

    click.echo(f"  Funding tx sent: {tx_hash.hex()}")
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    if receipt["status"] == 1:
        click.echo("  Agreement funded successfully")
    else:
        click.echo("  ERROR: funding transaction reverted", err=True)


@cli.command()
@click.option("--agreement", required=True, help="Agreement contract address")
def status(agreement):
    """Check the status of an agreement."""
    w3 = get_web3()
    agreement_abi = load_abi(AGREEMENT_ABI_PATH)

    contract = w3.eth.contract(
        address=Web3.to_checksum_address(agreement),
        abi=agreement_abi,
    )

    state_names = {0: "Created", 1: "Funded", 2: "Released", 3: "Refunded"}
    state = contract.functions.state().call()
    payer = contract.functions.payer().call()
    payee = contract.functions.payee().call()
    oracle_addr = contract.functions.oracle().call()
    token = contract.functions.token().call()
    amount = contract.functions.amount().call()
    deadline = contract.functions.deadline().call()
    condition_hash = contract.functions.conditionHash().call()

    current_time = w3.eth.get_block("latest")["timestamp"]
    time_remaining = max(0, deadline - current_time)
    hours_remaining = time_remaining / 3600

    click.echo(f"Agreement: {agreement}")
    click.echo(f"  State:          {state_names.get(state, 'Unknown')} ({state})")
    click.echo(f"  Payer:          {payer}")
    click.echo(f"  Payee:          {payee}")
    click.echo(f"  Oracle:         {oracle_addr}")
    click.echo(f"  Token:          {token}")
    click.echo(f"  Amount:         {amount}")
    click.echo(f"  Condition hash: {condition_hash.hex()}")
    click.echo(f"  Deadline:       {deadline} ({hours_remaining:.1f}h remaining)")

    if state == 1:  # Funded
        balance = w3.eth.get_balance(agreement) if token == "0x" + "0" * 40 else None
        if balance is not None:
            click.echo(f"  Balance:        {balance} wei")


@cli.command("claim-timeout")
@click.option("--agreement", required=True, help="Agreement contract address")
def claim_timeout(agreement):
    """Reclaim funds after deadline (payer only)."""
    w3 = get_web3()
    account = get_account(w3)
    agreement_abi = load_abi(AGREEMENT_ABI_PATH)

    contract = w3.eth.contract(
        address=Web3.to_checksum_address(agreement),
        abi=agreement_abi,
    )

    tx = contract.functions.claimTimeout().build_transaction({
        "from": account.address,
        "nonce": w3.eth.get_transaction_count(account.address),
        "gas": 100_000,
        "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
        "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
    })

    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    click.echo(f"  Timeout claim tx: {tx_hash.hex()}")

    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt["status"] == 1:
        click.echo("  Funds reclaimed successfully")
    else:
        click.echo("  ERROR: transaction reverted (deadline may not have passed yet)", err=True)


@cli.command("approve-release")
@click.option("--agreement", required=True, help="Agreement contract address")
def approve_release(agreement):
    """Approve mutual release (sends funds to payee). Both parties must approve."""
    w3 = get_web3()
    account = get_account(w3)
    agreement_abi = load_abi(AGREEMENT_ABI_PATH)

    contract = w3.eth.contract(
        address=Web3.to_checksum_address(agreement),
        abi=agreement_abi,
    )

    tx = contract.functions.approveMutualRelease().build_transaction({
        "from": account.address,
        "nonce": w3.eth.get_transaction_count(account.address),
        "gas": 100_000,
        "maxPriorityFeePerGas": w3.to_wei(1, "gwei"),
        "maxFeePerGas": max(w3.eth.gas_price * 2, w3.to_wei(2, "gwei")),
    })

    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    click.echo(f"  Mutual release approval tx: {tx_hash.hex()}")

    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt["status"] == 1:
        state = contract.functions.state().call()
        if state == 2:  # Released
            click.echo("  Both parties approved — funds released to payee")
        else:
            click.echo("  Your approval recorded. Waiting for the other party.")
    else:
        click.echo("  ERROR: transaction reverted", err=True)


if __name__ == "__main__":
    cli()
