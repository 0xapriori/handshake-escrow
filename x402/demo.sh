#!/bin/bash
#
# Handshake x402 Demo
#
# Runs the full agent-pays-for-service flow on a local Anvil testnet.
# Requires: anvil, python3, pip packages installed
#
# This is the fundraising demo — watch an agent autonomously discover,
# pay for, and receive a service in under 60 seconds.

set -e

echo "========================================="
echo "  Handshake x402 Demo"
echo "  Agent-native payments on Ethereum"
echo "========================================="
echo ""

# Anvil default accounts (DO NOT use these on mainnet)
# Account 0 = server/payee
PAYEE_KEY="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
PAYEE_ADDRESS="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
# Account 1 = agent/payer
AGENT_KEY="0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
RPC_URL="http://localhost:8545"

# Step 0: Start Anvil
echo "[0/4] Starting local Ethereum node (Anvil)..."
anvil --silent &
ANVIL_PID=$!
sleep 2

cleanup() {
    echo ""
    echo "Cleaning up..."
    kill $ANVIL_PID 2>/dev/null || true
    kill $SERVER_PID 2>/dev/null || true
}
trap cleanup EXIT

# Step 1: Start x402 server
echo "[1/4] Starting x402 payment server..."
RPC_URL=$RPC_URL \
PAYEE_ADDRESS=$PAYEE_ADDRESS \
TOKEN_ADDRESS="0x0000000000000000000000000000000000000000" \
RESOURCE_PRICE="10000000000000000" \
python3 "$SCRIPT_DIR/server/server.py" &
SERVER_PID=$!
sleep 2

echo ""

# Step 2: Run agent
echo "[2/4] Agent requesting paywalled resource..."
echo ""

RPC_URL=$RPC_URL \
AGENT_PRIVATE_KEY=$AGENT_KEY \
X402_SERVER_URL="http://localhost:8402" \
python3 "$SCRIPT_DIR/client/agent.py"

echo ""
echo "[3/4] Demo complete."
echo ""
echo "What just happened:"
echo "  1. Server gated an API resource behind HTTP 402"
echo "  2. Agent received 402 with on-chain payment terms"
echo "  3. Agent paid 0.01 ETH to the server's address"
echo "  4. Agent retried with tx proof, received the resource"
echo "  5. Zero human intervention. Zero platform dependency."
echo ""
echo "[4/4] This is Handshake."
